import type { ActiveExercise, ActiveSet } from '@/db/repos/workouts';
import { currentExercise, nextSet, setTitle, shownValues, valuesText, workingNumber } from '@/domain/workoutFlow';

type SetSpec = { done?: number; warmup?: boolean; kg?: number; reps?: number };

/** One exercise block; `done` is the minute the set was completed at. */
function block(id: string, sets: SetSpec[], opts: Partial<ActiveExercise> = {}): ActiveExercise {
  return {
    id,
    exerciseId: `ex-${id}`,
    exerciseName: id,
    muscleGroup: 'chest',
    equipment: 'barbell',
    position: 0,
    note: null,
    restSeconds: null,
    targetReps: null,
    sets: sets.map(
      (s, i): ActiveSet => ({
        id: `${id}${i + 1}`,
        position: i,
        weightKg: s.kg ?? 0,
        reps: s.reps ?? 0,
        isWarmup: s.warmup ?? false,
        completedAt: s.done === undefined ? null : new Date(Date.UTC(2026, 5, 1, 10, s.done)).toISOString(),
      }),
    ),
    ...opts,
  };
}

const current = (exercises: ActiveExercise[]) => currentExercise(exercises)?.id ?? null;

describe('currentExercise', () => {
  test('nothing done yet: the first one with sets', () => {
    expect(current([block('A', [{}]), block('B', [{}])])).toBe('A');
    expect(current([block('A', []), block('B', [{}])])).toBe('B');
  });

  test('in the middle of one: that one', () => {
    expect(current([block('A', [{ done: 1 }, {}]), block('B', [{}])])).toBe('A');
  });

  test('one finished: the next with something to do', () => {
    expect(current([block('A', [{ done: 1 }]), block('B', []), block('C', [{}])])).toBe('C');
  });

  test('done out of order: goes round to the one skipped', () => {
    expect(current([block('A', [{}]), block('B', [{ done: 1 }])])).toBe('A');
  });

  test('superset: follows the last set done, not the list', () => {
    expect(current([block('A', [{ done: 1 }, {}]), block('B', [{ done: 2 }, {}])])).toBe('B');
  });

  test('everything done: the one of the last set', () => {
    expect(current([block('A', [{ done: 2 }]), block('B', [{ done: 1 }])])).toBe('A');
  });

  test('an empty workout has none; one left without sets is still shown', () => {
    expect(current([])).toBeNull();
    expect(current([block('A', [])])).toBe('A');
  });
});

test('nextSet is the first set to do of the current exercise, or nothing', () => {
  const next = nextSet([block('A', [{ done: 1 }]), block('B', [{ done: 0 }, {}, {}])]);
  expect([next?.exercise.id, next?.set.id]).toEqual(['B', 'B2']);
  expect(nextSet([block('A', [{ done: 1 }])])).toBeNull();
  expect(nextSet([])).toBeNull();
});

test('sets are numbered without the warm-ups', () => {
  const e = block('A', [{ warmup: true }, {}, {}]);
  expect(e.sets.map((s) => setTitle(e, s.id))).toEqual(['Aquecimento', 'Série 1', 'Série 2']);
  expect(workingNumber(e, 'A3')).toEqual({ number: 2, total: 2 });
});

test('several warm-ups are told apart', () => {
  const e = block('A', [{ warmup: true }, { warmup: true }, {}]);
  expect(e.sets.map((s) => setTitle(e, s.id))).toEqual(['Aquecimento 1', 'Aquecimento 2', 'Série 1']);
});

describe('shownValues', () => {
  const previous = [
    { weightKg: 80, reps: 5 },
    { weightKg: 85, reps: 3 },
  ];
  const shown = (e: ActiveExercise, i: number, prev = previous) => shownValues(e, e.sets[i], prev);

  test('an empty set takes the last working set done today in this block', () => {
    const e = block('A', [{ done: 1, kg: 82.5, reps: 5 }, {}, {}]);
    expect(shown(e, 1)).toEqual({ weightKg: 82.5, reps: 5, suggested: { weightKg: true, reps: true } });
  });

  test('the first of the day takes the same set of last time, not counting warm-ups', () => {
    const e = block('A', [{ warmup: true, done: 1, kg: 40, reps: 10 }, {}, {}]);
    expect(shown(e, 1)).toMatchObject({ weightKg: 80, reps: 5 });
    expect(shown(e, 2)).toMatchObject({ weightKg: 85, reps: 3 });
  });

  test('without history nothing is suggested', () => {
    expect(shown(block('A', [{}]), 0, [])).toEqual({ weightKg: null, reps: null, suggested: { weightKg: false, reps: false } });
  });

  test("without history the reps come from the routine; the weight stays empty", () => {
    const e = block('A', [{}], { targetReps: 10 });
    expect(shown(e, 0, [])).toEqual({ weightKg: null, reps: 10, suggested: { weightKg: false, reps: true } });
  });

  test("today's sets and last time win over the routine", () => {
    const e = block('A', [{ done: 1, kg: 82.5, reps: 4 }, {}], { targetReps: 10 });
    expect(shown(e, 1)).toMatchObject({ weightKg: 82.5, reps: 4 });
    expect(shown(block('A', [{}], { targetReps: 10 }), 0)).toMatchObject({ weightKg: 80, reps: 5 });
  });

  test("the routine's reps are not for warm-ups, nor over what was written", () => {
    const e = block('A', [{ warmup: true }, { reps: 8 }], { targetReps: 10 });
    expect(shown(e, 0, []).reps).toBeNull();
    expect(shown(e, 1, [])).toMatchObject({ reps: 8, suggested: { reps: false } });
  });

  test('a warm-up gets no suggestion', () => {
    expect(shown(block('A', [{ warmup: true }]), 0)).toMatchObject({ weightKg: null, reps: null });
  });

  test('what was already written stays; only the other value is suggested', () => {
    expect(shown(block('A', [{ kg: 90 }]), 0)).toEqual({ weightKg: 90, reps: 5, suggested: { weightKg: false, reps: true } });
    expect(shown(block('A', [{ reps: 8 }]), 0)).toEqual({ weightKg: 80, reps: 8, suggested: { weightKg: true, reps: false } });
  });

  test('on a bodyweight exercise, 0 kg with reps written is an answer', () => {
    const e = block('A', [{ reps: 8 }], { equipment: 'body only' });
    expect(shown(e, 0)).toEqual({ weightKg: 0, reps: 8, suggested: { weightKg: false, reps: false } });
  });

  test('a done set shows what was done', () => {
    const e = block('A', [{ done: 1, kg: 0, reps: 8 }]);
    expect(shown(e, 0)).toEqual({ weightKg: 0, reps: 8, suggested: { weightKg: false, reps: false } });
  });

  test('the same exercise in two blocks does not mix them', () => {
    const first = block('A', [{ done: 1, kg: 100, reps: 5 }], { exerciseId: 'x' });
    const second = block('B', [{}], { exerciseId: 'x' });
    expect(currentExercise([first, second])?.id).toBe('B');
    expect(shownValues(second, second.sets[0], previous)).toMatchObject({ weightKg: 80, reps: 5 });
  });
});

test('valuesText never makes up the half that is missing', () => {
  expect(valuesText({ weightKg: 82.5, reps: 5 })).toBe('82,5 kg × 5');
  expect(valuesText({ weightKg: 0, reps: 8 })).toBe('0 kg × 8');
  expect(valuesText({ weightKg: null, reps: 10 })).toBe('10 reps');
  expect(valuesText({ weightKg: null, reps: 1 })).toBe('1 rep');
  expect(valuesText({ weightKg: 80, reps: null })).toBe('80 kg');
  expect(valuesText({ weightKg: null, reps: null })).toBeNull();
});
