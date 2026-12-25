import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { pubsub, matchChannel } from './pubsub';
import prisma from '../db';

let io: SocketIOServer;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    path: '/ws',
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', async (socket: Socket) => {
    const { matchid, since } = socket.handshake.query as { matchid?: string; since?: string };

    if (!matchid) {
      socket.disconnect(true);
      return;
    }

    // Join match-specific room
    socket.join(`match:${matchid}`);

    // ─── Missed-ball recovery ────────────────────────────────────────────────
    const sinceSeq = since ? parseInt(since, 10) : 0;
    if (sinceSeq > 0) {
      try {
        const missed = await prisma.delivery.findMany({
          where: {
            match: { slug: matchid },
            seq: { gt: sinceSeq },
          },
          orderBy: { seq: 'asc' },
        });

        for (const ball of missed) {
          socket.emit('ball', { type: 'ball', seq: ball.seq, ...ball });
        }
      } catch (err) {
        console.error('[socket] missed-ball recovery error:', err);
      }
    }

    // ─── Forward pub/sub events to this socket's room ───────────────────────
    // (The simulator publishes to pubsub; this handler fans out to all sockets)
    // This is handled globally below.

    socket.on('disconnect', () => {
      socket.leave(`match:${matchid}`);
    });
  });

  // ─── Global pub/sub → socket.io broadcast ───────────────────────────────
  // The simulator publishes to pubsub; here we forward to WebSocket clients.
  // Using a wildcard pattern — subscribe to all match channels.
  pubsub.on('broadcast', ({ room, event, data }: { room: string; event: string; data: unknown }) => {
    io.to(room).emit(event, data);
  });

  return io;
}

/**
 * Broadcast a ball event to all clients watching a match.
 * Called by the simulator and any other score-producing code.
 */
export function broadcastBall(matchSlug: string, payload: object): void {
  if (!io) return;
  pubsub.emit('broadcast', {
    room: `match:${matchSlug}`,
    event: 'ball',
    data: payload,
  });
}

/**
 * Broadcast a scoreboard update.
 */
export function broadcastScore(matchSlug: string, payload: object): void {
  if (!io) return;
  pubsub.emit('broadcast', {
    room: `match:${matchSlug}`,
    event: 'score',
    data: payload,
  });
}

/**
 * Broadcast a chat message.
 */
export function broadcastChat(matchSlug: string, payload: object): void {
  if (!io) return;
  pubsub.emit('broadcast', {
    room: `match:${matchSlug}`,
    event: 'chat',
    data: payload,
  });
}

/**
 * Broadcast a leaderboard update.
 */
export function broadcastLeaderboard(matchSlug: string, payload: object): void {
  if (!io) return;
  pubsub.emit('broadcast', {
    room: `match:${matchSlug}`,
    event: 'leaderboard',
    data: payload,
  });
}

export function broadcastCommentary(matchSlug: string, deliveryId: string, commentary: string): void {
  if (!io) return;
  pubsub.emit('broadcast', {
    room: `match:${matchSlug}`,
    event: 'commentary',
    data: { deliveryId, commentary },
  });
}

export { io };
