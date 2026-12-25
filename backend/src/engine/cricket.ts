/**
 * Cricket scoring engine.
 * Pure functions — no database or side-effects here.
 * All cricket rule logic lives in this module.
 */

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped' | 'hitwicket';

export interface DeliveryInput {
  runs: number;          // runs off the bat
  extras: number;        // extra runs
  extraType: ExtraType;
  isWicket: boolean;
  wicketType?: WicketType;
  dismissedPlayer?: string;
  batsmanName: string;
  bowlerName: string;
}

export interface InningsState {
  runs: number;
  wickets: number;
  overs: number;         // completed overs
  balls: number;         // balls in current over (0–5, legal deliveries only)
  extras: number;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
  status: 'pending' | 'active' | 'completed';
}

export interface ScoringResult {
  newState: InningsState;
  totalRuns: number;
  isLegal: boolean;
  overCompleted: boolean;
  inningsCompleted: boolean;
  strikeRotated: boolean;
}

/**
 * Determine which delivery bucket a run total belongs to for predictions.
 */
export function runBucket(runs: number): '0-5' | '6-10' | '11+' {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Returns the prediction score given expected and actual bucket.
 * Bucket order: 0-5, 6-10, 11+
 */
export function predictionScore(predicted: string, actual: string): number {
  if (predicted === actual) return 10;
  const order = ['0-5', '6-10', '11+'];
  const pi = order.indexOf(predicted);
  const ai = order.indexOf(actual);
  if (pi === -1 || ai === -1) return 0;
  if (Math.abs(pi - ai) === 1) return 3;
  return 0;
}

/**
 * Returns whether a delivery is legal (counts towards over ball count).
 * Wides and no-balls are not legal deliveries.
 */
export function isLegalDelivery(extraType: ExtraType): boolean {
  return extraType !== 'wide' && extraType !== 'noball';
}

/**
 * Apply a delivery to innings state and return the new state.
 */
export function applyDelivery(
  state: InningsState,
  delivery: DeliveryInput,
  maxOvers: number,
  maxWickets: number = 10,
): ScoringResult {
  const legal = isLegalDelivery(delivery.extraType);
  const totalRuns = delivery.runs + delivery.extras;

  let newState: InningsState = { ...state };
  newState.runs += totalRuns;
  newState.extras += delivery.extras;

  let overCompleted = false;
  let inningsCompleted = false;
  let strikeRotated = false;

  // Wicket
  if (delivery.isWicket) {
    newState.wickets += 1;
  }

  // Advance ball count for legal deliveries
  if (legal) {
    newState.balls += 1;
    if (newState.balls >= 6) {
      newState.balls = 0;
      newState.overs += 1;
      overCompleted = true;
    }
  }

  // Strike rotation rules:
  // - Odd runs off bat → striker and non-striker swap
  // - End of over → swap regardless (new bowler faces original striker)
  // - Wicket with odd runs → new batsman takes strike unless rotated
  const batRuns = delivery.runs; // runs off bat (not extras like byes/leg-byes)
  
  if (overCompleted) {
    // End of over: always rotate so non-striker becomes striker for next over
    const temp = newState.strikerName;
    newState.strikerName = newState.nonStrikerName;
    newState.nonStrikerName = temp;
    strikeRotated = true;
  } else if (batRuns % 2 === 1) {
    // Odd runs off bat mid-over: rotate
    const temp = newState.strikerName;
    newState.strikerName = newState.nonStrikerName;
    newState.nonStrikerName = temp;
    strikeRotated = true;
  }

  // Innings complete conditions
  if (newState.wickets >= maxWickets || newState.overs >= maxOvers) {
    newState.status = 'completed';
    inningsCompleted = true;
  }

  return { newState, totalRuns, isLegal: legal, overCompleted, inningsCompleted, strikeRotated };
}

/**
 * Calculate current run rate.
 */
export function currentRunRate(runs: number, overs: number, balls: number): number {
  const totalOvers = overs + balls / 6;
  if (totalOvers === 0) return 0;
  return Math.round((runs / totalOvers) * 100) / 100;
}

/**
 * Required run rate for 2nd innings.
 */
export function requiredRunRate(target: number, runs: number, overs: number, balls: number, maxOvers: number): number {
  const ballsLeft = (maxOvers * 6) - (overs * 6 + balls);
  const runsNeeded = target - runs;
  if (ballsLeft <= 0 || runsNeeded <= 0) return 0;
  return Math.round((runsNeeded / (ballsLeft / 6)) * 100) / 100;
}

// ─── Simulator helpers ────────────────────────────────────────────────────────

/**
 * Weighted random outcome generator for realistic cricket simulation.
 */
export interface SimulatedBall {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType?: WicketType;
}

const OUTCOMES: Array<{ weight: number; fn: () => SimulatedBall }> = [
  { weight: 25, fn: () => ({ runs: 0, extras: 0, extraType: null, isWicket: false }) }, // dot
  { weight: 28, fn: () => ({ runs: 1, extras: 0, extraType: null, isWicket: false }) }, // single
  { weight: 12, fn: () => ({ runs: 2, extras: 0, extraType: null, isWicket: false }) }, // double
  { weight: 4,  fn: () => ({ runs: 3, extras: 0, extraType: null, isWicket: false }) }, // triple
  { weight: 14, fn: () => ({ runs: 4, extras: 0, extraType: null, isWicket: false }) }, // four
  { weight: 7,  fn: () => ({ runs: 6, extras: 0, extraType: null, isWicket: false }) }, // six
  { weight: 6,  fn: () => ({ runs: 1, extras: 1, extraType: 'wide', isWicket: false }) }, // wide
  { weight: 3,  fn: () => ({ runs: 0, extras: 1, extraType: 'noball', isWicket: false }) }, // no-ball
  { weight: 1,  fn: () => ({ runs: 0, extras: 1, extraType: 'bye', isWicket: false }) }, // bye
];

const WICKET_TYPES: WicketType[] = ['bowled', 'caught', 'lbw', 'runout', 'stumped', 'hitwicket'];
const WICKET_WEIGHTS = [25, 40, 20, 8, 5, 2];

function weightedRandom<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function simulateBall(wicketProbability: number = 0.05): SimulatedBall {
  // First decide if it's a wicket
  if (Math.random() < wicketProbability) {
    const wicketType = weightedRandom(WICKET_TYPES, WICKET_WEIGHTS);
    return {
      runs: 0,
      extras: 0,
      extraType: null,
      isWicket: true,
      wicketType,
    };
  }

  const outcome = weightedRandom(OUTCOMES, OUTCOMES.map(o => o.weight));
  return outcome.fn();
}

/**
 * Generate a ball sequence number within a match.
 * seq is 1-indexed and monotonically increasing.
 */
export function nextSeq(currentMax: number): number {
  return currentMax + 1;
}
