import { bestMarks, findRecords } from '@/domain/records';
import type { PerformedSet } from '@/domain/types';

const at = (minute: number) => `2026-06-01T10:${String(minute).padStart(2, '0')}:00Z`;
const s = (setId: string, weightKg: number, reps: number, minute: number, over: Partial<PerformedSet> = {}): PerformedSet => ({
  setId,
  weightKg,
  reps,
  isWarmup: false,
  completedAt: at(minute),
  ...over,
});

describe('findRecords', () => {
  const sequence = [
    s('a', 60, 5, 1), // first valid set ever: not a PR
    s('b', 62.5, 5, 2), // heavier and higher e1RM
    s('c', 62.5, 5, 3), // equal, not strictly greater
    s('d', 60, 8, 4), // e1RM 76.0 beats 72.9, weight does not
  ];

  test('marks heaviest and e1RM PRs in the plan example', () => {
    expect(findRecords(sequence)).toEqual([
      { setId: 'b', kind: 'heaviest' },
      { setId: 'b', kind: 'e1rm' },
      { setId: 'd', kind: 'e1rm' },
    ]);
  });

  test('the first valid set ever is not a PR', () => {
    expect(findRecords([s('a', 100, 5, 1)])).toEqual([]);
  });

  test('sorts by completedAt itself', () => {
    const shuffled = [sequence[3], sequence[1], sequence[0], sequence[2]];
    expect(findRecords(shuffled)).toEqual(findRecords(sequence));
  });

  test('ignores warm-up sets', () => {
    const sets = [s('a', 60, 5, 1), s('w', 100, 5, 2, { isWarmup: true }), s('b', 62.5, 5, 3)];
    expect(findRecords(sets)).toEqual([
      { setId: 'b', kind: 'heaviest' },
      { setId: 'b', kind: 'e1rm' },
    ]);
  });

  test('ignores uncompleted sets', () => {
    const sets = [s('a', 60, 5, 1), s('u', 100, 5, 2, { completedAt: null }), s('b', 62.5, 5, 3)];
    expect(findRecords(sets)).toEqual([
      { setId: 'b', kind: 'heaviest' },
      { setId: 'b', kind: 'e1rm' },
    ]);
  });

  test('a set over 12 reps can be a heaviest PR but never an e1RM PR', () => {
    const sets = [s('a', 60, 5, 1), s('b', 65, 15, 2)];
    expect(findRecords(sets)).toEqual([{ setId: 'b', kind: 'heaviest' }]);
  });

  test('the first e1RM ever is not a PR, even after sets with no e1RM', () => {
    const sets = [s('a', 40, 15, 1), s('b', 40, 10, 2)];
    expect(findRecords(sets)).toEqual([]);
  });
});

describe('bestMarks', () => {
  test('the heaviest set and the best e1RM, each from the first time it was reached', () => {
    const sets = [
      s('a', 80, 5, 1),
      s('b', 85, 3, 2), // heaviest, and best e1RM (93.5)
      s('c', 85, 2, 3), // same weight later: not the mark
      s('w', 120, 1, 4, { isWarmup: true }),
      s('x', 70, 20, 5), // no e1RM over 12 reps
    ];
    expect(bestMarks(sets)).toEqual({
      heaviest: { setId: 'b', weightKg: 85, reps: 3, completedAt: at(2) },
      e1rm: { setId: 'b', e1rm: 93.5, weightKg: 85, reps: 3, completedAt: at(2) },
    });
  });

  test('a heaviest set of more than 12 reps still counts as the heaviest', () => {
    expect(bestMarks([s('a', 50, 5, 1), s('b', 60, 15, 2)]).heaviest?.setId).toBe('b');
  });

  test('nothing valid, no marks', () => {
    expect(bestMarks([s('w', 100, 5, 1, { isWarmup: true })])).toEqual({ heaviest: null, e1rm: null });
  });
});
