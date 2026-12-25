import {
  applyDelivery,
  isLegalDelivery,
  runBucket,
  predictionScore,
  currentRunRate,
  simulateBall,
  InningsState,
} from '../src/engine/cricket';

const freshState = (): InningsState => ({
  runs: 0,
  wickets: 0,
  overs: 0,
  balls: 0,
  extras: 0,
  strikerName: 'Virat',
  nonStrikerName: 'Rohit',
  bowlerName: 'Bumrah',
  status: 'active',
});

describe('Cricket Engine', () => {
  // ─── Legal deliveries ────────────────────────────────────────────────────
  test('single increments runs and rotates strike', () => {
    const result = applyDelivery(freshState(), {
      runs: 1, extras: 0, extraType: null,
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.runs).toBe(1);
    expect(result.newState.balls).toBe(1);
    expect(result.newState.strikerName).toBe('Rohit'); // odd run → rotated
    expect(result.isLegal).toBe(true);
  });

  test('dot ball does not rotate strike', () => {
    const result = applyDelivery(freshState(), {
      runs: 0, extras: 0, extraType: null,
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.strikerName).toBe('Virat');
    expect(result.newState.balls).toBe(1);
  });

  test('four adds 4 runs', () => {
    const result = applyDelivery(freshState(), {
      runs: 4, extras: 0, extraType: null,
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.runs).toBe(4);
  });

  test('six adds 6 runs', () => {
    const result = applyDelivery(freshState(), {
      runs: 6, extras: 0, extraType: null,
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.runs).toBe(6);
  });

  // ─── Illegals ─────────────────────────────────────────────────────────────
  test('wide does not increment ball count', () => {
    const result = applyDelivery(freshState(), {
      runs: 0, extras: 1, extraType: 'wide',
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.balls).toBe(0);
    expect(result.isLegal).toBe(false);
    expect(result.newState.runs).toBe(1); // extra
  });

  test('no-ball does not increment ball count', () => {
    const result = applyDelivery(freshState(), {
      runs: 0, extras: 1, extraType: 'noball',
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.balls).toBe(0);
    expect(result.isLegal).toBe(false);
  });

  // ─── Over completion ──────────────────────────────────────────────────────
  test('6 legal balls complete an over and rotate strike', () => {
    let state = freshState();
    for (let i = 0; i < 6; i++) {
      const r = applyDelivery(state, {
        runs: 0, extras: 0, extraType: null,
        isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
      }, 20);
      state = r.newState;
      if (i === 5) {
        expect(r.overCompleted).toBe(true);
      }
    }
    expect(state.overs).toBe(1);
    expect(state.balls).toBe(0);
    // End of over: strike rotated
    expect(state.strikerName).toBe('Rohit');
  });

  test('wide does not count towards over completion', () => {
    let state = freshState();
    // 5 legal + 1 wide + 1 legal = 6 legal
    for (let i = 0; i < 5; i++) {
      const r = applyDelivery(state, {
        runs: 0, extras: 0, extraType: null,
        isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
      }, 20);
      state = r.newState;
    }
    // wide
    const wideResult = applyDelivery(state, {
      runs: 0, extras: 1, extraType: 'wide',
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(wideResult.overCompleted).toBe(false);
    state = wideResult.newState;
    expect(state.balls).toBe(5); // still 5

    // 6th legal ball → over complete
    const finalResult = applyDelivery(state, {
      runs: 0, extras: 0, extraType: null,
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(finalResult.overCompleted).toBe(true);
  });

  // ─── Wicket ───────────────────────────────────────────────────────────────
  test('wicket increments wicket count', () => {
    const result = applyDelivery(freshState(), {
      runs: 0, extras: 0, extraType: null,
      isWicket: true, wicketType: 'bowled',
      batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.newState.wickets).toBe(1);
  });

  test('10 wickets ends innings', () => {
    let state = freshState();
    state.wickets = 9;
    const result = applyDelivery(state, {
      runs: 0, extras: 0, extraType: null,
      isWicket: true, wicketType: 'caught',
      batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.inningsCompleted).toBe(true);
    expect(result.newState.status).toBe('completed');
  });

  // ─── Max overs ────────────────────────────────────────────────────────────
  test('20 overs ends innings', () => {
    let state = freshState();
    state.overs = 19;
    state.balls = 5;
    const result = applyDelivery(state, {
      runs: 0, extras: 0, extraType: null,
      isWicket: false, batsmanName: 'Virat', bowlerName: 'Bumrah',
    }, 20);
    expect(result.overCompleted).toBe(true);
    expect(result.inningsCompleted).toBe(true);
  });

  // ─── Run bucket ───────────────────────────────────────────────────────────
  test('runBucket 0-5', () => {
    expect(runBucket(0)).toBe('0-5');
    expect(runBucket(5)).toBe('0-5');
  });
  test('runBucket 6-10', () => {
    expect(runBucket(6)).toBe('6-10');
    expect(runBucket(10)).toBe('6-10');
  });
  test('runBucket 11+', () => {
    expect(runBucket(11)).toBe('11+');
    expect(runBucket(24)).toBe('11+');
  });

  // ─── Prediction scoring ───────────────────────────────────────────────────
  test('exact bucket = 10 points', () => {
    expect(predictionScore('6-10', '6-10')).toBe(10);
  });
  test('adjacent bucket = 3 points', () => {
    expect(predictionScore('0-5', '6-10')).toBe(3);
    expect(predictionScore('6-10', '11+')).toBe(3);
  });
  test('wrong bucket = 0 points', () => {
    expect(predictionScore('0-5', '11+')).toBe(0);
  });

  // ─── Run rate ─────────────────────────────────────────────────────────────
  test('run rate calculation', () => {
    expect(currentRunRate(100, 10, 0)).toBe(10);
    expect(currentRunRate(0, 0, 0)).toBe(0);
    expect(currentRunRate(36, 3, 3)).toBeCloseTo(10.29, 1);
  });

  // ─── Simulator ───────────────────────────────────────────────────────────
  test('simulateBall returns valid structure', () => {
    const ball = simulateBall(0);
    expect(typeof ball.runs).toBe('number');
    expect(typeof ball.isWicket).toBe('boolean');
    expect(ball.isWicket).toBe(false); // prob = 0
  });

  test('simulateBall always returns wicket at prob=1', () => {
    const ball = simulateBall(1);
    expect(ball.isWicket).toBe(true);
  });

  // ─── isLegalDelivery ─────────────────────────────────────────────────────
  test('isLegalDelivery', () => {
    expect(isLegalDelivery(null)).toBe(true);
    expect(isLegalDelivery('bye')).toBe(true);
    expect(isLegalDelivery('legbye')).toBe(true);
    expect(isLegalDelivery('wide')).toBe(false);
    expect(isLegalDelivery('noball')).toBe(false);
  });
});
