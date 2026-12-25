# KrikBuzz Live 🏏

> Real-time cricket match centre with AI commentary, live predictions, fan chat, and WebSocket ball-by-ball updates.

## Quick Start

### Prerequisites
- Node.js 18+
- npm 9+

### 1 — Backend
```bash
cd backend
cp .env.example .env        # edit if needed
npm install
npm run db:push             # create SQLite dev database
npm run db:seed             # admin + fan users + demo match
npm run dev                 # starts on http://localhost:4000
```

### 2 — Frontend
```bash
cd frontend
cp .env.example .env.local  # edit if needed
npm install
npm run dev                 # starts on http://localhost:3000
```

Open **http://localhost:3000** — the demo match simulator starts automatically.

### Demo accounts
| Role  | Email                    | Password   |
|-------|--------------------------|------------|
| Admin | admin@krikbuzz.live      | admin1234  |
| Fan   | fan@krikbuzz.live        | fan12345   |

---

## Pages

| Path | Description |
|------|-------------|
| `/` | Landing page with live match preview |
| `/login` | Sign in |
| `/register` | Create account |
| `/match/demo` | Live scoreboard + ball feed |
| `/match/demo/predictions` | Predict next-over runs |
| `/match/demo/chat` | Real-time fan chat |
| `/match/demo/ask` | Ask AI about the match |
| `/leaderboard` | Prediction leaderboard |
| `/admin` | Admin dashboard (admin role required) |

---

## REST API

```
GET  /api/health
POST /api/auth/signup          { email, password, name }
POST /api/auth/login           { email, password }
GET  /api/matches
GET  /api/matches/:id
GET  /api/matches/:id/balls?since=<seq>
POST /api/matches/:id/predictions   { innings, over, bucket }
GET  /api/matches/:id/leaderboard
POST /api/matches/:id/chat          { text }
GET  /api/matches/:id/chat
POST /api/matches/:id/ask           { question }
POST /api/matches/:id/simulate      (admin only)
```

## WebSocket

Connect: `ws://localhost:4000/ws?matchid=demo&since=<lastSeq>`

Events emitted by server:
- `ball`        — new delivery (includes score snapshot)
- `score`       — scoreboard update
- `chat`        — new chat message
- `leaderboard` — updated rankings
- `commentary`  — AI commentary for a delivery

---

## Environment Variables

### Backend `.env`
```
DATABASE_URL=file:./dev.db
JWT_SECRET=change-me
PORT=4000
FRONTEND_URL=http://localhost:3000
SIMULATOR_INTERVAL_MS=3000
GEMINI_API_KEY=          # optional — enables real AI commentary
OPENROUTER_API_KEY=      # alternative AI provider
```

### Frontend `.env.local`
```
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_WS_URL=http://localhost:4000
```

---

## Running Tests

```bash
cd backend
npm test
```

44 tests covering:
- Cricket scoring engine (legal/illegal balls, wickets, overs, run rate)
- Prediction bucket assignment and scoring
- Auth endpoints (signup, login, role enforcement)

---

## Production Deployment

### Database
Change `DATABASE_URL` to a PostgreSQL connection string and run:
```bash
npx prisma migrate deploy
```

### Hosting
- **Backend**: Railway, Render, Fly.io — set all env vars, run `npm start`
- **Frontend**: Vercel — set `NEXT_PUBLIC_API_URL` to your backend URL
- **Redis**: Add `REDIS_URL` and swap `pubsub.ts` for `socket.io-redis` adapter for multi-instance scaling
