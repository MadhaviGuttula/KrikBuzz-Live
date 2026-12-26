# KrikBuzz Live — Architecture

## System Overview

```
Browser (Next.js)
     │
     ├── REST (fetch)   ──► Express API  ──► Prisma ──► SQLite / PostgreSQL
     │
     └── WebSocket ─────► Socket.IO  ◄── In-process PubSub ◄── Simulator
```

## Backend (`/backend`)

```
src/
  server.ts        Entry point — creates HTTP + Socket.IO server, starts simulator
  app.ts           Express app — routes, CORS, helmet, morgan
  db.ts            Prisma singleton
  engine/
    cricket.ts     Pure cricket scoring logic (no I/O, fully testable)
  services/
    matchService.ts  Match/innings query helpers
    simulator.ts     Auto-running demo match generator
  socket/
    socketServer.ts  Socket.IO setup + missed-ball recovery
    pubsub.ts        In-process EventEmitter pub/sub (swap for Redis adapter)
  middleware/
    auth.ts          JWT verify, requireAdmin guard
  routes/
    auth.ts          /api/auth/*
    matches.ts       /api/matches/* + chat + predictions + ask
    admin.ts         /api/admin/*
  ai/
    provider.ts      Gemini / OpenRouter / fallback commentary + moderation
prisma/
  schema.prisma    Database schema
  seed.ts          Seed admin user and demo match
```

## Frontend (`/frontend`)

```
app/                         Next.js App Router pages
  page.tsx                   Landing
  login/page.tsx             Login
  register/page.tsx          Register
  match/[id]/page.tsx        Live match dashboard
  match/[id]/predictions/    Predict next over
  match/[id]/chat/           Fan chat
  match/[id]/ask/            Ask the Match AI
  leaderboard/               Leaderboard
  admin/                     Admin dashboard
components/
  Navbar.tsx                 Responsive nav
  match/
    Scoreboard.tsx           Live scoreboard component
    BallFeed.tsx             Ball-by-ball delivery list
    ConnectionStatus.tsx     WS connection indicator
  ui/
    Spinner.tsx
    OfflineBanner.tsx
lib/
  api.ts                     Typed fetch wrapper for all backend calls
  auth-context.tsx           React context for JWT + user state
  socket.ts                  Socket.IO client factory
  use-match-socket.ts        React hook — WS connection + missed-ball recovery
```

## Key Design Decisions

### Missed-ball recovery
- Every delivery gets a monotonically increasing `seq` per match
- On WS connect, client passes `?since=<lastSeq>`
- Server queries `deliveries WHERE seq > since` and replays them in order before live stream begins
- Client deduplicates by tracking seen `seq` values

### Cricket scoring engine
- Fully isolated in `engine/cricket.ts` — pure functions, no DB calls
- `applyDelivery()` returns new state without mutation
- Wide / no-ball → `isLegal = false`, ball count not incremented
- 6 legal balls → `overCompleted = true`, strike rotated
- 10 wickets or max overs → `inningsCompleted = true`

### AI commentary
- Generated with `setImmediate()` after the delivery is stored and broadcast
- Never delays live score updates
- Falls back to template strings when no AI key is configured
- Stored in `deliveries.commentary` column

### Prediction grading
- Triggered automatically at end of each over in the simulator
- Runs bucket classification + point assignment in a transaction
- Leaderboard updated and broadcast via WebSocket

### Security
- JWT verified on every protected request in Express middleware
- `requireAdmin` checks `user.role === 'admin'` server-side
- Passwords hashed with bcrypt (cost 12)
- API keys only in env vars — never in frontend code
- CORS restricted to `FRONTEND_URL`

### Scalability path
- Swap `pubsub.ts` EventEmitter for `@socket.io/redis-adapter` to support multiple backend instances
- Change `DATABASE_URL` to PostgreSQL for production
- Add `REDIS_URL` for session/rate-limit state sharing
## Data Model

KrikBuzz uses PostgreSQL to store application data.

Main entities:

- **User:** Stores user details, email, password hash, and role.
- **Match:** Stores match title, teams, format, and match status.
- **Delivery:** Stores ball-by-ball match events, runs, wickets, and sequence number.
- **Prediction:** Stores user predictions for match outcomes.
- **ChatMessage:** Stores messages sent by users during a match.

Relationships:
- A user can make multiple predictions.
- A match contains multiple deliveries.
- A match can have multiple chat messages.
- Users can participate in multiple matches.

## Trade-offs

- **PostgreSQL:** Chosen for reliable structured data storage and relationships.
- **REST API:** Used for retrieving match information and handling user actions.
- **Socket.IO:** Used for real-time match updates and chat.
- **Next.js:** Used to build the frontend and provide a responsive user experience.
- **Deployment:** Frontend and backend are hosted separately to simplify deployment and maintenance.

These decisions keep the application modular and make future improvements easier.
