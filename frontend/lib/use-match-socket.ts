'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Delivery, InningsSummary, LeaderboardEntry, ChatMessage } from './api';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export interface LiveScore {
  runs: number;
  wickets: number;
  overs: number;
  balls: number;
  striker: string;
  nonStriker: string;
  bowler: string;
}

interface UseMatchSocketOptions {
  matchId: string;
  initialBalls?: Delivery[];
  onBall?: (ball: Delivery & { score?: LiveScore }) => void;
  onScore?: (score: LiveScore) => void;
  onChat?: (msg: ChatMessage) => void;
  onLeaderboard?: (entries: LeaderboardEntry[]) => void;
  onCommentary?: (data: { deliveryId: string; commentary: string }) => void;
}

export function useMatchSocket({
  matchId,
  initialBalls = [],
  onBall,
  onScore,
  onChat,
  onLeaderboard,
  onCommentary,
}: UseMatchSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const lastSeqRef = useRef<number>(
    initialBalls.length > 0 ? Math.max(...initialBalls.map(b => b.seq)) : 0
  );
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  // Track seen seqs to prevent duplicate processing
  const seenSeqs = useRef<Set<number>>(new Set(initialBalls.map(b => b.seq)));

  const connect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    const sock = io(WS_URL, {
      path: '/ws',
      query: { matchid: matchId, since: String(lastSeqRef.current) },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    sock.on('connect', () => {
      setConnected(true);
      setReconnecting(false);
    });

    sock.on('disconnect', () => {
      setConnected(false);
    });

    sock.on('reconnect_attempt', () => {
      setReconnecting(true);
    });

    sock.on('reconnect', () => {
      setConnected(true);
      setReconnecting(false);
      // Update since query param so server sends missed balls
      sock.io.opts.query = { matchid: matchId, since: String(lastSeqRef.current) };
    });

    sock.on('ball', (data: Delivery & { score?: LiveScore; type?: string; deliveryId?: string; commentary?: string }) => {
      // Commentary-only update
      if (data.type === 'commentary' && data.deliveryId && data.commentary) {
        onCommentary?.({ deliveryId: data.deliveryId, commentary: data.commentary });
        return;
      }
      // Skip duplicates
      if (data.seq && seenSeqs.current.has(data.seq)) return;
      if (data.seq) {
        seenSeqs.current.add(data.seq);
        lastSeqRef.current = Math.max(lastSeqRef.current, data.seq);
      }
      onBall?.(data);
      if (data.score) onScore?.(data.score);
    });

    sock.on('score', (data: LiveScore) => {
      onScore?.(data);
    });

    sock.on('chat', (data: ChatMessage) => {
      onChat?.(data);
    });

    sock.on('leaderboard', (data: { type: string; data: LeaderboardEntry[] }) => {
      onLeaderboard?.(data.data);
    });

    sock.on('commentary', (data: { deliveryId: string; commentary: string }) => {
      onCommentary?.(data);
    });

    socketRef.current = sock;
  }, [matchId, onBall, onScore, onChat, onLeaderboard, onCommentary]);

  useEffect(() => {
    connect();
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [connect]);

  return { connected, reconnecting };
}
