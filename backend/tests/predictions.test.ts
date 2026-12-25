import { runBucket, predictionScore } from '../src/engine/cricket';

describe('Prediction system', () => {
  describe('runBucket', () => {
    test.each([
      [0, '0-5'], [3, '0-5'], [5, '0-5'],
      [6, '6-10'], [8, '6-10'], [10, '6-10'],
      [11, '11+'], [18, '11+'], [24, '11+'],
    ])('%i runs → %s', (runs, expected) => {
      expect(runBucket(runs)).toBe(expected);
    });
  });

  describe('predictionScore', () => {
    test('exact match → 10 points', () => {
      expect(predictionScore('0-5',  '0-5' )).toBe(10);
      expect(predictionScore('6-10', '6-10')).toBe(10);
      expect(predictionScore('11+',  '11+' )).toBe(10);
    });

    test('adjacent bucket → 3 points', () => {
      expect(predictionScore('0-5',  '6-10')).toBe(3);
      expect(predictionScore('6-10', '0-5' )).toBe(3);
      expect(predictionScore('6-10', '11+' )).toBe(3);
      expect(predictionScore('11+',  '6-10')).toBe(3);
    });

    test('two steps away → 0 points', () => {
      expect(predictionScore('0-5', '11+')).toBe(0);
      expect(predictionScore('11+', '0-5')).toBe(0);
    });

    test('invalid bucket → 0 points', () => {
      expect(predictionScore('invalid', '6-10')).toBe(0);
    });
  });
});
