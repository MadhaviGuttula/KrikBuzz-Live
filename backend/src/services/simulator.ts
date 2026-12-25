/**
 * Live match simulator.
 * - Runs automatically for the "demo" match.
 * - Generates one delivery every SIMULATOR_INTERVAL_MS milliseconds.
 * - Stores every delivery in the database.
 * - Broadcasts every delivery via WebSocket.
 * - Uses a distributed lock flag to prevent duplicate instances.
 */

import prisma from '../db';
import { simulateBall, applyDelivery, InningsState } from '../engine/cricket';
import { broadcastBall, broadcastScore } from '../socket/socketServer';
import { generateCommentary } from '../ai/provider';

const DEMO_MATCH_SLUG = 'demo';
const INTERVAL_MS = parseInt(process.env.SIMULATOR_INTERVAL_MS || '3000', 10);

// Lock flag — simple in-process guard against double-start
let simulatorRunning = false;
let simulatorTimer: NodeJS.Timeout | null = null;

// Player name pools
const BATSMEN = [
  'Virat Singh', 'Rohit Sharma', 'KL Rahul', 'Suryakumar Yadav',
  'Hardik Patel', 'Rishabh Pant', 'Dinesh Kartik', 'Axar Patel',
  'Ravindra Jadeja', 'Bhuvneshwar Kumar', 'Jasprit Bumrah',
];
const BOWLERS = [
  'Jasprit Bumrah', 'Mohammed Shami', 'Bhuvneshwar Kumar',
  'Yuzvendra Chahal', 'Ravindra Jadeja', 'Axar Patel',
  'Hardik Patel', 'Arshdeep Singh', 'Shardul Thakur',
];

function pickBatsmen(exclude: string[] = []): [string, string] {
  const pool = BATSMEN.filter((b) => !exclude.includes(b));
  const a = pool[Math.floor(Math.random() * pool.length)];
  const pool2 = pool.filter((b) => b !== a);
  const b = pool2[Math.floor(Math.random() * pool2.length)];
  return [a, b];
}

function pickBowler(currentBowler: string): string {
  const pool = BOWLERS.filter((b) => b !== currentBowler);
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function ensureDemoMatch(): Promise<void> {
  // Check if demo match exists
  const existing = await prisma.match.findUnique({ where: { slug: DEMO_MATCH_SLUG } });
  if (existing) return;

  // Create teams
  const teamA = await prisma.team.upsert({
    where: { name: 'Mumbai Mavericks' },
    create: { name: 'Mumbai Mavericks', shortName: 'MM', color: '#1e3a5f' },
    update: {},
  });

  const teamB = await prisma.team.upsert({
    where: { name: 'Delhi Dragons' },
    create: { name: 'Delhi Dragons', shortName: 'DD', color: '#7c3238' },
    update: {},
  });

  // Create match
  const match = await prisma.match.create({
    data: {
      slug: DEMO_MATCH_SLUG,
      title: 'Mumbai Mavericks vs Delhi Dragons — Live Demo',
      status: 'live',
      format: 'T20',
      totalOvers: 20,
      venue: 'KrikBuzz Stadium, Mumbai',
      homeTeamId: teamA.id,
      awayTeamId: teamB.id,
      currentInnings: 1,
      startedAt: new Date(),
    },
  });

  // Create 1st innings
  const [striker, nonStriker] = pickBatsmen();
  const bowler = pickBowler('');
  await prisma.innings.create({
    data: {
      matchId: match.id,
      inningsNumber: 1,
      battingTeamId: teamA.id,
      status: 'active',
      strikerName: striker,
      nonStrikerName: nonStriker,
      bowlerName: bowler,
    },
  });

  console.log('[simulator] Demo match created.');
}

async function tickSimulator(): Promise<void> {
  try {
    // Reload match state from DB every tick (keeps state consistent on restart)
    const match = await prisma.match.findUnique({
      where: { slug: DEMO_MATCH_SLUG },
      include: {
        innings: {
          where: { status: { not: 'completed' } },
          orderBy: { inningsNumber: 'asc' },
          take: 1,
        },
        homeTeam: true,
        awayTeam: true,
      },
    });

    if (!match) return;

    // If match is completed, restart it
    if (match.status === 'completed') {
      await restartDemoMatch(match.id);
      return;
    }

    const inning = match.innings[0];
    if (!inning) {
      await restartDemoMatch(match.id);
      return;
    }

    const state: InningsState = {
      runs: inning.runs,
      wickets: inning.wickets,
      overs: inning.overs,
      balls: inning.balls,
      extras: inning.extras,
      strikerName: inning.strikerName,
      nonStrikerName: inning.nonStrikerName,
      bowlerName: inning.bowlerName,
      status: inning.status as 'pending' | 'active' | 'completed',
    };

    // Simulate a ball
    const wicketProb = state.wickets < 7 ? 0.05 : 0.08; // higher wicket prob late innings
    const ball = simulateBall(wicketProb);

    // Get next seq number
    const maxSeqRow = await prisma.delivery.aggregate({
      where: { matchId: match.id },
      _max: { seq: true },
    });
    const seq = (maxSeqRow._max.seq ?? 0) + 1;

    // Apply scoring rules
    const result = applyDelivery(state, {
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      dismissedPlayer: ball.isWicket ? state.strikerName : undefined,
      batsmanName: state.strikerName,
      bowlerName: state.bowlerName,
    }, match.totalOvers, 10);

    // Handle new batsman after wicket
    let newStriker = result.newState.strikerName;
    let newNonStriker = result.newState.nonStrikerName;
    
    if (ball.isWicket) {
      const usedPlayers = [result.newState.nonStrikerName, result.newState.bowlerName];
      const previousBatsmen = await prisma.delivery.findMany({
        where: { matchId: match.id, inningsNumber: inning.inningsNumber, isWicket: true },
        select: { dismissedPlayer: true },
      });
      const dismissed = previousBatsmen.map((d) => d.dismissedPlayer).filter(Boolean) as string[];
      const pool = BATSMEN.filter((b) => !usedPlayers.includes(b) && !dismissed.includes(b));
      newStriker = pool.length > 0 ? pool[0] : 'Team Tail';
    }

    // Handle new bowler at end of over
    let newBowler = result.newState.bowlerName;
    if (result.overCompleted) {
      newBowler = pickBowler(state.bowlerName);
    }

    // Store delivery in DB (atomic with innings update)
    const [delivery] = await prisma.$transaction([
      prisma.delivery.create({
        data: {
          matchId: match.id,
          seq,
          inningsNumber: inning.inningsNumber,
          overNumber: state.overs,
          ballNumber: state.balls + 1,
          runs: ball.runs,
          extras: ball.extras,
          extraType: ball.extraType,
          totalRuns: result.totalRuns,
          isLegal: result.isLegal,
          isWicket: ball.isWicket,
          wicketType: ball.wicketType || null,
          dismissedPlayer: ball.isWicket ? state.strikerName : null,
          batsmanName: state.strikerName,
          bowlerName: state.bowlerName,
        },
      }),
      prisma.innings.update({
        where: { id: inning.id },
        data: {
          runs: result.newState.runs,
          wickets: result.newState.wickets,
          overs: result.newState.overs,
          balls: result.newState.balls,
          extras: result.newState.extras,
          strikerName: newStriker,
          nonStrikerName: newNonStriker,
          bowlerName: newBowler,
          status: result.inningsCompleted ? 'completed' : 'active',
        },
      }),
    ]);

    // Handle innings transition
    if (result.inningsCompleted) {
      if (inning.inningsNumber === 1) {
        // Start 2nd innings
        const [s2, ns2] = pickBatsmen();
        const b2 = pickBowler('');
        await prisma.innings.create({
          data: {
            matchId: match.id,
            inningsNumber: 2,
            battingTeamId: match.awayTeamId,
            status: 'active',
            strikerName: s2,
            nonStrikerName: ns2,
            bowlerName: b2,
            targetRuns: result.newState.runs + 1,
          },
        });
        await prisma.match.update({
          where: { id: match.id },
          data: { currentInnings: 2 },
        });
      } else {
        // Match over
        await prisma.match.update({
          where: { id: match.id },
          data: { status: 'completed', completedAt: new Date() },
        });
      }
    }

    // Grade any pending predictions for this over
    if (result.overCompleted) {
      await gradePredictions(match.id, inning.inningsNumber, state.overs);
    }

    // Build broadcast payload
    const broadcastPayload = {
      type: 'ball',
      seq,
      deliveryId: delivery.id,
      matchSlug: DEMO_MATCH_SLUG,
      inningsNumber: inning.inningsNumber,
      overNumber: state.overs,
      ballNumber: state.balls + 1,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      totalRuns: result.totalRuns,
      isLegal: result.isLegal,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType || null,
      dismissedPlayer: ball.isWicket ? state.strikerName : null,
      batsmanName: state.strikerName,
      bowlerName: state.bowlerName,
      score: {
        runs: result.newState.runs,
        wickets: result.newState.wickets,
        overs: result.newState.overs,
        balls: result.newState.balls,
        striker: newStriker,
        nonStriker: newNonStriker,
        bowler: newBowler,
      },
    };

    broadcastBall(DEMO_MATCH_SLUG, broadcastPayload);
    broadcastScore(DEMO_MATCH_SLUG, { type: 'score', ...broadcastPayload.score });

    // Generate AI commentary asynchronously (never blocks scoring)
    setImmediate(async () => {
      try {
        const innings = await prisma.innings.findFirst({
          where: { matchId: match.id, inningsNumber: inning.inningsNumber },
        });
        const commentary = await generateCommentary({
          runs: ball.runs,
          extras: ball.extras,
          extraType: ball.extraType,
          isWicket: ball.isWicket,
          wicketType: ball.wicketType,
          batsmanName: state.strikerName,
          bowlerName: state.bowlerName,
          totalScore: result.newState.runs,
          wickets: result.newState.wickets,
          overs: `${result.newState.overs}.${result.newState.balls}`,
          matchTitle: match.title,
        });
        await prisma.delivery.update({
          where: { id: delivery.id },
          data: { commentary },
        });
        // Broadcast commentary update
        broadcastBall(DEMO_MATCH_SLUG, { type: 'commentary', deliveryId: delivery.id, commentary });
      } catch (err) {
        console.error('[simulator] commentary error:', err);
      }
    });

  } catch (err) {
    console.error('[simulator] tick error:', err);
  }
}

async function gradePredictions(matchId: string, inningsNumber: number, overNumber: number): Promise<void> {
  try {
    // Calculate runs scored in this over
    const balls = await prisma.delivery.findMany({
      where: { matchId, inningsNumber, overNumber },
    });
    const overRuns = balls.reduce((sum, b) => sum + b.totalRuns, 0);
    const { runBucket, predictionScore } = await import('../engine/cricket');
    const actualBucket = runBucket(overRuns);

    // Find all predictions for this over
    const predictions = await prisma.prediction.findMany({
      where: { matchId, inningsNumber, overNumber, status: 'pending' },
    });

    for (const pred of predictions) {
      const points = predictionScore(pred.bucket, actualBucket);
      const status = points === 10 ? 'correct' : points === 3 ? 'adjacent' : 'wrong';

      await prisma.prediction.update({
        where: { id: pred.id },
        data: { actualRuns: overRuns, actualBucket, points, status },
      });

      // Update leaderboard
      await prisma.leaderboardEntry.upsert({
        where: { matchId_userId: { matchId, userId: pred.userId } },
        create: {
          matchId,
          userId: pred.userId,
          totalPoints: points,
          correctPredictions: status === 'correct' ? 1 : 0,
          totalPredictions: 1,
        },
        update: {
          totalPoints: { increment: points },
          correctPredictions: { increment: status === 'correct' ? 1 : 0 },
          totalPredictions: { increment: 1 },
        },
      });
    }

    if (predictions.length > 0) {
      const { broadcastLeaderboard } = await import('../socket/socketServer');
      const { getLeaderboard } = await import('./matchService');
      const leaderboard = await getLeaderboard(matchId);
      broadcastLeaderboard(DEMO_MATCH_SLUG, { type: 'leaderboard', data: leaderboard });
    }
  } catch (err) {
    console.error('[simulator] gradePredictions error:', err);
  }
}

async function restartDemoMatch(matchId: string): Promise<void> {
  console.log('[simulator] Match completed. Restarting demo match...');

  // Delete old data
  await prisma.delivery.deleteMany({ where: { matchId } });
  await prisma.innings.deleteMany({ where: { matchId } });
  await prisma.prediction.deleteMany({ where: { matchId } });
  await prisma.leaderboardEntry.deleteMany({ where: { matchId } });
  await prisma.chatMessage.deleteMany({ where: { matchId } });

  // Reset match
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { homeTeam: true },
  });
  if (!match) return;

  await prisma.match.update({
    where: { id: matchId },
    data: {
      status: 'live',
      currentInnings: 1,
      startedAt: new Date(),
      completedAt: null,
      winnerTeamId: null,
      winMargin: null,
    },
  });

  const [striker, nonStriker] = pickBatsmen();
  const bowler = pickBowler('');
  await prisma.innings.create({
    data: {
      matchId,
      inningsNumber: 1,
      battingTeamId: match.homeTeamId,
      status: 'active',
      strikerName: striker,
      nonStrikerName: nonStriker,
      bowlerName: bowler,
    },
  });
}

export function startSimulator(): void {
  if (simulatorRunning) {
    console.log('[simulator] Already running — skipping duplicate start.');
    return;
  }

  simulatorRunning = true;
  console.log(`[simulator] Starting. Interval: ${INTERVAL_MS}ms`);

  simulatorTimer = setInterval(tickSimulator, INTERVAL_MS);
}

export function stopSimulator(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
  simulatorRunning = false;
  console.log('[simulator] Stopped.');
}
