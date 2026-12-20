import type { SetInput } from '@/domain/types';
import { isValidSet, setVolume, totalVolume } from '@/domain/volume';

const done = '2026-06-01T10:00:00Z';
const set = (over: Partial<SetInput> = {}): SetInput => ({
  weightKg: 80,
  reps: 8,
  isWarmup: false,
  completedAt: done,
  ...over,
});

describe('isValidSet', () => {
  test('a completed working set with weight and reps is valid', () => {
    expect(isValidSet(set())).toBe(true);
  });

  test.each([
    ['a warm-up set', { isWarmup: true }],
    ['an uncompleted set', { completedAt: null }],
    ['a set with zero reps', { reps: 0 }],
    ['a set with zero weight', { weightKg: 0 }],
  ])('%s is not valid', (_label, over) => {
    expect(isValidSet(set(over))).toBe(false);
  });
});

describe('setVolume', () => {
  test('80 kg x 8, completed and not a warm-up, is 640', () => {
    expect(setVolume(set())).toBe(640);
  });

  test('a warm-up set has no volume', () => {
    expect(setVolume(set({ isWarmup: true }))).toBe(0);
  });

  test('an uncompleted set has no volume', () => {
    expect(setVolume(set({ completedAt: null }))).toBe(0);
  });

  test('a set with more than 12 reps still counts', () => {
    expect(setVolume(set({ weightKg: 20, reps: 15 }))).toBe(300);
  });
});

describe('totalVolume', () => {
  test('sums only valid sets', () => {
    const sets = [set(), set({ weightKg: 100, reps: 5 }), set({ isWarmup: true }), set({ completedAt: null })];
    expect(totalVolume(sets)).toBe(1140);
  });

  test('is 0 for no sets', () => {
    expect(totalVolume([])).toBe(0);
  });
});
