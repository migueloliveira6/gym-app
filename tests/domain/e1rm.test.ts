import { estimateE1rm } from '@/domain/e1rm';

describe('estimateE1rm (Epley, rounded to 0.1 kg)', () => {
  test('a single rep is the weight itself', () => {
    expect(estimateE1rm(100, 1)).toBe(100);
  });

  test('100 kg x 5 gives 116.7', () => {
    expect(estimateE1rm(100, 5)).toBe(116.7);
  });

  test('80 kg x 8 gives 101.3', () => {
    expect(estimateE1rm(80, 8)).toBe(101.3);
  });

  test('12 reps is the last rep count with an estimate', () => {
    expect(estimateE1rm(50, 12)).toBe(70);
  });

  test('more than 12 reps has no estimate', () => {
    expect(estimateE1rm(100, 13)).toBeNull();
  });

  test('zero weight has no estimate', () => {
    expect(estimateE1rm(0, 5)).toBeNull();
  });

  test('zero reps has no estimate', () => {
    expect(estimateE1rm(100, 0)).toBeNull();
  });
});
