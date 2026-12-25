import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../db';
import { authenticate, requireAdmin, optionalAuth } from '../middleware/auth';
import { getMatchBySlug, getBallsSince, formatMatchSummary, getLeaderboard } from '../services/matchService';
import { startSimulator, stopSimulator } from '../services/simulator';
import { moderateMessage } from '../ai/provider';
import { broadcastChat } from '../socket/socketServer';
import { generateText } from '../ai/provider';
import { runBucket, predictionScore } from '../engine/cricket';

const router = Router();

// Express 5 params are typed as string | string[] — unwrap to string
function param(p: string | string[]): string {
  return Array.isArray(p) ? p[0] : p;
}

// ─── Rate limiting (in-memory per user, 5 messages / 10 seconds) ─────────────
const chatRateLimitMap = new Map<string, number[]>();

function checkChatRateLimit(userId: string): boolean {
  const now = Date.now();
  const windowMs = 10_000;
  const maxMessages = 5;

  const timestamps = (chatRateLimitMap.get(userId) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxMessages) return false;

  timestamps.push(now);
  chatRateLimitMap.set(userId, timestamps);
  return true;
}

// ─── GET /api/matches ─────────────────────────────────────────────────────────
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  const matches = await prisma.match.findMany({
    include: { homeTeam: true, awayTeam: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ matches });
});

// ─── GET /api/matches/:id ─────────────────────────────────────────────────────
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const match = await getMatchBySlug(param(req.params.id));
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  res.json(formatMatchSummary(match));
});

// ─── GET /api/matches/:id/balls?since=<seq> ───────────────────────────────────
router.get('/:id/balls', async (req: Request, res: Response): Promise<void> => {
  const since = parseInt((req.query.since as string) || '0', 10);
  const balls = await getBallsSince(param(req.params.id), since);
  res.json({ balls });
});

// ─── POST /api/matches/:id/predictions ───────────────────────────────────────
const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(0),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

router.post('/:id/predictions', authenticate, async (req: Request, res: Response): Promise<void> => {
  const parsed = predictionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { innings, over, bucket } = parsed.data;
  const userId = req.user!.userId;

  // Look up match
  const match = await prisma.match.findUnique({ where: { slug: param(req.params.id) } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  // Lock check: if the over has already started, reject
  const currentInning = await prisma.innings.findFirst({
    where: { matchId: match.id, inningsNumber: innings },
  });
  if (!currentInning) {
    res.status(404).json({ error: 'Innings not found' });
    return;
  }

  if (currentInning.overs > over || (currentInning.overs === over && currentInning.balls > 0)) {
    res.status(409).json({ error: 'Over has already started. Predictions are locked.' });
    return;
  }

  // Duplicate prevention
  try {
    const prediction = await prisma.prediction.create({
      data: {
        matchId: match.id,
        userId,
        inningsNumber: innings,
        overNumber: over,
        bucket,
      },
    });
    res.status(201).json(prediction);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      res.status(409).json({ error: 'You have already predicted for this over' });
      return;
    }
    throw err;
  }
});

// ─── GET /api/matches/:id/leaderboard ────────────────────────────────────────
router.get('/:id/leaderboard', async (req: Request, res: Response): Promise<void> => {
  const match = await prisma.match.findUnique({ where: { slug: param(req.params.id) } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const leaderboard = await getLeaderboard(match.id);
  res.json({ leaderboard });
});

// ─── POST /api/matches/:id/chat ───────────────────────────────────────────────
const chatSchema = z.object({
  text: z.string().min(1).max(500),
});

router.post('/:id/chat', authenticate, async (req: Request, res: Response): Promise<void> => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const userId = req.user!.userId;
  const { text } = parsed.data;

  // Rate limit
  if (!checkChatRateLimit(userId)) {
    res.status(429).json({ error: 'Too many messages. Please wait a moment.' });
    return;
  }

  // AI moderation
  const modResult = await moderateMessage(text);
  if (modResult.blocked) {
    res.status(422).json({ error: modResult.reason || 'Message blocked by moderation.' });
    return;
  }

  const match = await prisma.match.findUnique({ where: { slug: param(req.params.id) } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }

  const message = await prisma.chatMessage.create({
    data: { matchId: match.id, userId, text },
    include: { user: { select: { name: true } } },
  });

  const payload = {
    id: message.id,
    text: message.text,
    username: message.user.name,
    createdAt: message.createdAt,
  };

  broadcastChat(param(req.params.id), { type: 'chat', ...payload });
  res.status(201).json(payload);
});

// ─── GET /api/matches/:id/chat ────────────────────────────────────────────────
router.get('/:id/chat', optionalAuth, async (req: Request, res: Response): Promise<void> => {
  const match = await prisma.match.findUnique({ where: { slug: param(req.params.id) } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const messages = await prisma.chatMessage.findMany({
    where: { matchId: match.id },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });

  res.json({
    messages: messages.map((m) => ({
      id: m.id,
      text: m.text,
      username: m.user.name,
      createdAt: m.createdAt,
    })),
  });
});

// ─── POST /api/matches/:id/ask ────────────────────────────────────────────────
const askSchema = z.object({
  question: z.string().min(1).max(500),
});

router.post('/:id/ask', authenticate, async (req: Request, res: Response): Promise<void> => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { question } = parsed.data;
  const userId = req.user!.userId;

  const match = await getMatchBySlug(param(req.params.id));
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  // Build verified match context from DB (never from AI knowledge)
  const summary = formatMatchSummary(match)!;

  const topDeliveries = await prisma.delivery.findMany({
    where: { matchId: match.id },
    orderBy: { seq: 'desc' },
    take: 30,
  });

  const lastOver = topDeliveries.filter(
    (d) => d.overNumber === (summary.innings[summary.currentInnings - 1]?.overs ?? 0) - 1,
  );
  const lastOverRuns = lastOver.reduce((s, d) => s + d.totalRuns, 0);

  const matchContext = `
MATCH: ${summary.title}
STATUS: ${summary.status}
FORMAT: ${summary.format} (${match.totalOvers} overs)
VENUE: ${summary.venue}

INNINGS DATA (from database):
${summary.innings.map((inn) => `
  Innings ${inn.inningsNumber}: ${inn.battingTeam.name} batting
  Score: ${inn.runs}/${inn.wickets} in ${inn.overs}.${inn.balls} overs
  Run rate: ${inn.runRate}
  Current striker: ${inn.strikerName}
  Non-striker: ${inn.nonStrikerName}
  Current bowler: ${inn.bowlerName}
  ${inn.targetRuns ? `Target: ${inn.targetRuns} runs` : ''}
`).join('')}

RECENT DELIVERIES (last 10, from database):
${topDeliveries.slice(0, 10).map((d) => `  Seq ${d.seq}: ${d.batsmanName} vs ${d.bowlerName} — ${d.runs} runs${d.isWicket ? ' WICKET' : ''}${d.extraType ? ` (${d.extraType})` : ''}`).join('\n')}

LAST OVER RUNS: ${lastOverRuns}

TOTAL WICKETS FALLEN: ${summary.innings.reduce((s, i) => s + i.wickets, 0)}
`.trim();

  const prompt = `You are "Ask the Match", an AI assistant for the cricket match above.
Answer the user's question using ONLY the data provided in MATCH DATA below.
If the data doesn't contain the answer, say "I don't have that information available."
Never invent statistics, scores, or player names.
Keep answers brief (1-3 sentences).

MATCH DATA:
${matchContext}

USER QUESTION: ${question}

Answer:`;

  const result = await generateText(prompt);
  const answer = result.text || 'I cannot answer that question with the available match data.';

  // Store question and answer
  await prisma.askHistory.create({
    data: { matchId: match.id, userId, question, answer },
  });

  res.json({ question, answer });
});

// ─── POST /api/matches/:id/simulate (admin only) ──────────────────────────────
router.post('/:id/simulate', authenticate, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const { action } = req.body as { action?: string };

  if (action === 'stop') {
    stopSimulator();
    res.json({ status: 'stopped' });
    return;
  }

  startSimulator();
  res.json({ status: 'started' });
});

// ─── GET /api/matches/:id/predictions (user's own) ───────────────────────────
router.get('/:id/predictions', authenticate, async (req: Request, res: Response): Promise<void> => {
  const match = await prisma.match.findUnique({ where: { slug: param(req.params.id) } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const predictions = await prisma.prediction.findMany({
    where: { matchId: match.id, userId: req.user!.userId },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ predictions });
});

export default router;
