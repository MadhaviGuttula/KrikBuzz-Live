import prisma from '../db';
import { currentRunRate } from '../engine/cricket';

export async function getMatchBySlug(slug: string) {
  const match = await prisma.match.findUnique({
    where: { slug },
    include: {
      homeTeam: true,
      awayTeam: true,
      innings: {
        include: { battingTeam: true },
        orderBy: { inningsNumber: 'asc' },
      },
    },
  });
  return match;
}

export async function getMatchById(id: string) {
  return prisma.match.findUnique({
    where: { id },
    include: {
      homeTeam: true,
      awayTeam: true,
      innings: {
        include: { battingTeam: true },
        orderBy: { inningsNumber: 'asc' },
      },
    },
  });
}

export interface MatchSummary {
  id: string;
  slug: string;
  title: string;
  status: string;
  format: string;
  venue: string;
  homeTeam: { id: string; name: string; shortName: string };
  awayTeam: { id: string; name: string; shortName: string };
  currentInnings: number;
  innings: Array<{
    inningsNumber: number;
    battingTeam: { name: string; shortName: string };
    runs: number;
    wickets: number;
    overs: number;
    balls: number;
    extras: number;
    runRate: number;
    strikerName: string;
    nonStrikerName: string;
    bowlerName: string;
    status: string;
    targetRuns: number | null;
  }>;
}

export function formatMatchSummary(match: Awaited<ReturnType<typeof getMatchBySlug>>): MatchSummary | null {
  if (!match) return null;

  return {
    id: match.id,
    slug: match.slug,
    title: match.title,
    status: match.status,
    format: match.format,
    venue: match.venue,
    homeTeam: { id: match.homeTeam.id, name: match.homeTeam.name, shortName: match.homeTeam.shortName },
    awayTeam: { id: match.awayTeam.id, name: match.awayTeam.name, shortName: match.awayTeam.shortName },
    currentInnings: match.currentInnings,
    innings: match.innings.map((inn) => ({
      inningsNumber: inn.inningsNumber,
      battingTeam: { name: inn.battingTeam.name, shortName: inn.battingTeam.shortName },
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      balls: inn.balls,
      extras: inn.extras,
      runRate: currentRunRate(inn.runs, inn.overs, inn.balls),
      strikerName: inn.strikerName,
      nonStrikerName: inn.nonStrikerName,
      bowlerName: inn.bowlerName,
      status: inn.status,
      targetRuns: inn.targetRuns,
    })),
  };
}

export async function getBallsSince(matchSlug: string, since: number) {
  return prisma.delivery.findMany({
    where: {
      match: { slug: matchSlug },
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
    take: 500,
  });
}

export async function getLeaderboard(matchId: string) {
  const entries = await prisma.leaderboardEntry.findMany({
    where: { matchId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: [{ totalPoints: 'desc' }, { correctPredictions: 'desc' }],
    take: 100,
  });

  return entries.map((e, idx) => ({
    rank: idx + 1,
    userId: e.userId,
    username: e.user.name,
    totalPoints: e.totalPoints,
    correctPredictions: e.correctPredictions,
    totalPredictions: e.totalPredictions,
  }));
}
