import type { Db } from '@/db/Db';
import { createRoutine } from '@/db/repos/routines';
import {
  addExercise,
  addSet,
  completeSet,
  discardWorkout,
  finishWorkout,
  getActiveWorkout,
  lastPerformance,
  removeExercise,
  removeSet,
  reorderExercises,
  startWorkout,
  uncompleteSet,
  updateExerciseNote,
  updateSet,
} from '@/db/repos/workouts';

import { BENCH, createSeededDb, FLYES, PULLUPS, SQUAT } from '../helpers/fixtures';

const T0 = '2026-06-01T10:00:00.000Z';
const T1 = '2026-06-01T11:00:00.000Z';

type LoggedSet = [weightKg: number, reps: number, warmup?: boolean];

/** Logs and finishes a whole workout through the repository, returning its id. */
async function logWorkout(db: Db, startedAt: string, exercises: [string, LoggedSet[]][]): Promise<string> {
  const workoutId = await startWorkout(db, { now: startedAt });
  for (const [exerciseId, sets] of exercises) {
    const weId = await addExercise(db, workoutId, exerciseId);
    for (const [weightKg, reps, isWarmup = false] of sets) {
      const setId = await addSet(db, weId, { weightKg, reps, isWarmup });
      await completeSet(db, setId, startedAt);
    }
  }
  const ended = new Date(Date.parse(startedAt) + 3600_000).toISOString();
  await finishWorkout(db, workoutId, ended);
  return workoutId;
}

let db: Db;
beforeEach(async () => {
  db = await createSeededDb();
});

describe('startWorkout', () => {
  test('from a routine creates its exercises in order with targetSets empty sets each', async () => {
    const routineId = await createRoutine(db, {
      name: 'Pernas e peito',
      items: [
        { exerciseId: SQUAT, targetSets: 3, targetReps: 5, restSeconds: 180 },
        { exerciseId: BENCH, targetSets: 2, targetReps: 8, restSeconds: 120 },
      ],
    });
    const id = await startWorkout(db, { routineId, now: T0 });
    const workout = await getActiveWorkout(db);

    expect(workout).toMatchObject({ id, routineId, name: 'Pernas e peito', startedAt: T0 });
    expect(workout?.exercises.map((e) => [e.exerciseId, e.sets.length, e.targetReps, e.restSeconds])).toEqual([
      [SQUAT, 3, 5, 180],
      [BENCH, 2, 8, 120],
    ]);
    expect(workout?.exercises[0].sets[0]).toMatchObject({ weightKg: 0, reps: 0, isWarmup: false, completedAt: null });
  });

  test('the same exercise twice in the routine keeps the reps and rest of each', async () => {
    const routineId = await createRoutine(db, {
      name: 'Pernas',
      items: [
        { exerciseId: SQUAT, targetSets: 3, targetReps: 5, restSeconds: 180 },
        { exerciseId: SQUAT, targetSets: 2, targetReps: 12, restSeconds: 60 },
      ],
    });
    const id = await startWorkout(db, { routineId, now: T0 });
    await addExercise(db, id, SQUAT); // a third one, not in the routine
    await addExercise(db, id, BENCH);
    const workout = await getActiveWorkout(db);
    expect(workout?.exercises.map((e) => [e.targetReps, e.restSeconds])).toEqual([
      [5, 180],
      [12, 60],
      [5, 180],
      [null, null],
    ]);
  });

  test('an empty workout has no exercises and a default name', async () => {
    await startWorkout(db, { now: T0 });
    expect(await getActiveWorkout(db)).toMatchObject({ name: 'Treino livre', routineId: null, exercises: [] });
  });

  test('uses the given name', async () => {
    await startWorkout(db, { name: 'Braços', now: T0 });
    expect((await getActiveWorkout(db))?.name).toBe('Braços');
  });

  test('a second start while one is active throws workout_already_active', async () => {
    await startWorkout(db, { now: T0 });
    await expect(startWorkout(db, { now: T1 })).rejects.toThrow('workout_already_active');
  });

  test('a new workout can start once the active one is finished', async () => {
    await logWorkout(db, T0, [[BENCH, [[60, 5]]]]);
    await expect(startWorkout(db, { now: T1 })).resolves.toEqual(expect.any(String));
  });
});

describe('getActiveWorkout', () => {
  test('is null with no active workout', async () => {
    await logWorkout(db, T0, [[BENCH, [[60, 5]]]]);
    expect(await getActiveWorkout(db)).toBeNull();
  });

  test('includes exercise name and equipment, and no rest for exercises outside a routine', async () => {
    const id = await startWorkout(db, { now: T0 });
    await addExercise(db, id, PULLUPS);
    expect((await getActiveWorkout(db))?.exercises[0]).toMatchObject({
      exerciseId: PULLUPS,
      exerciseName: 'Pullups',
      equipment: 'body only',
      restSeconds: null,
      targetReps: null,
      note: null,
      sets: [],
    });
  });
});

describe('addSet', () => {
  test('with init uses the given values', async () => {
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    await addSet(db, we, { weightKg: 50, reps: 12, isWarmup: true });
    expect((await getActiveWorkout(db))?.exercises[0].sets[0]).toMatchObject({ weightKg: 50, reps: 12, isWarmup: true });
  });

  test('without init copies weight and reps from the previous set of the exercise in this workout', async () => {
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    await addSet(db, we, { weightKg: 60, reps: 5 });
    await addSet(db, we, { weightKg: 70, reps: 3 });
    await addSet(db, we);
    expect((await getActiveWorkout(db))?.exercises[0].sets.map((s) => [s.weightKg, s.reps, s.isWarmup])).toEqual([
      [60, 5, false],
      [70, 3, false],
      [70, 3, false],
    ]);
  });

  test('the first set without init copies the first set of the last session', async () => {
    await logWorkout(db, '2026-05-01T10:00:00.000Z', [[BENCH, [[50, 10]]]]);
    await logWorkout(db, '2026-05-20T10:00:00.000Z', [[BENCH, [[40, 10, true], [80, 8], [82.5, 6]]]]);
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    await addSet(db, we);
    expect((await getActiveWorkout(db))?.exercises[0].sets[0]).toMatchObject({ weightKg: 80, reps: 8 });
  });

  test('the first set ever of an exercise starts at 0 and 0', async () => {
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    await addSet(db, we);
    expect((await getActiveWorkout(db))?.exercises[0].sets[0]).toMatchObject({ weightKg: 0, reps: 0 });
  });
});

describe('updateSet', () => {
  test('changes weight, reps and warm-up', async () => {
    const id = await startWorkout(db, { now: T0 });
    const setId = await addSet(db, await addExercise(db, id, BENCH));
    await updateSet(db, setId, { weightKg: 82.5 });
    await updateSet(db, setId, { reps: 6, isWarmup: true });
    expect((await getActiveWorkout(db))?.exercises[0].sets[0]).toMatchObject({ weightKg: 82.5, reps: 6, isWarmup: true });
  });

  test.each([
    [{ weightKg: 1000.5 }],
    [{ weightKg: -1 }],
    [{ reps: 101 }],
    [{ reps: -1 }],
    [{ reps: 2.5 }],
    [{ weightKg: Number.NaN }],
  ])('%p throws invalid_set', async (patch) => {
    const id = await startWorkout(db, { now: T0 });
    const setId = await addSet(db, await addExercise(db, id, BENCH));
    await expect(updateSet(db, setId, patch)).rejects.toThrow('invalid_set');
  });

  test('1000 kg and 100 reps are allowed', async () => {
    const id = await startWorkout(db, { now: T0 });
    const setId = await addSet(db, await addExercise(db, id, BENCH));
    await expect(updateSet(db, setId, { weightKg: 1000, reps: 100 })).resolves.toBeUndefined();
  });
});

describe('completing sets', () => {
  test('completeSet stores completed_at and uncompleteSet clears it', async () => {
    const id = await startWorkout(db, { now: T0 });
    const setId = await addSet(db, await addExercise(db, id, BENCH), { weightKg: 60, reps: 5 });
    await completeSet(db, setId, T1);
    expect((await getActiveWorkout(db))?.exercises[0].sets[0].completedAt).toBe(T1);
    await uncompleteSet(db, setId);
    expect((await getActiveWorkout(db))?.exercises[0].sets[0].completedAt).toBeNull();
  });

  test('a set with no reps cannot be completed', async () => {
    const id = await startWorkout(db, { now: T0 });
    const setId = await addSet(db, await addExercise(db, id, BENCH));
    await expect(completeSet(db, setId, T1)).rejects.toThrow('invalid_set');
  });
});

describe('removing and reordering', () => {
  test('removeSet deletes one set', async () => {
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    const a = await addSet(db, we, { weightKg: 60, reps: 5 });
    await addSet(db, we, { weightKg: 70, reps: 5 });
    await removeSet(db, a);
    expect((await getActiveWorkout(db))?.exercises[0].sets.map((s) => s.weightKg)).toEqual([70]);
  });

  test('removeExercise deletes the exercise and its sets', async () => {
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    await addSet(db, we, { weightKg: 60, reps: 5 });
    await addExercise(db, id, SQUAT);
    await removeExercise(db, we);
    expect((await getActiveWorkout(db))?.exercises.map((e) => e.exerciseId)).toEqual([SQUAT]);
    expect(await db.all('SELECT id FROM sets')).toEqual([]);
  });

  test('reorderExercises puts the exercises in the given order', async () => {
    const id = await startWorkout(db, { now: T0 });
    const a = await addExercise(db, id, BENCH);
    const b = await addExercise(db, id, SQUAT);
    const c = await addExercise(db, id, FLYES);
    await reorderExercises(db, id, [c, a, b]);
    expect((await getActiveWorkout(db))?.exercises.map((e) => e.exerciseId)).toEqual([FLYES, BENCH, SQUAT]);
  });

  test('reorderExercises with ids that are not exactly the workout exercises throws invalid_order', async () => {
    const id = await startWorkout(db, { now: T0 });
    const a = await addExercise(db, id, BENCH);
    await addExercise(db, id, SQUAT);
    await expect(reorderExercises(db, id, [a])).rejects.toThrow('invalid_order');
  });

  test('the same exercise can be added twice', async () => {
    const id = await startWorkout(db, { now: T0 });
    await addExercise(db, id, BENCH);
    await addExercise(db, id, BENCH);
    expect((await getActiveWorkout(db))?.exercises.map((e) => e.exerciseId)).toEqual([BENCH, BENCH]);
  });

  test('updateExerciseNote stores a note, and an empty note clears it', async () => {
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    await updateExerciseNote(db, we, 'Pega mais fechada');
    expect((await getActiveWorkout(db))?.exercises[0].note).toBe('Pega mais fechada');
    await updateExerciseNote(db, we, '  ');
    expect((await getActiveWorkout(db))?.exercises[0].note).toBeNull();
  });
});

describe('finishWorkout', () => {
  test('drops uncompleted sets, stores ended_at and returns the summary', async () => {
    const id = await startWorkout(db, { now: T0 });
    const bench = await addExercise(db, id, BENCH);
    const squat = await addExercise(db, id, SQUAT);
    await completeSet(db, await addSet(db, bench, { weightKg: 40, reps: 10, isWarmup: true }), T0);
    await completeSet(db, await addSet(db, bench, { weightKg: 80, reps: 8 }), T0);
    await addSet(db, bench, { weightKg: 80, reps: 8 }); // never completed
    await addSet(db, squat, { weightKg: 100, reps: 5 }); // never completed: the exercise goes too

    const summary = await finishWorkout(db, id, '2026-06-01T11:05:30.000Z');

    expect(summary).toMatchObject({
      workoutId: id,
      name: 'Treino livre',
      startedAt: T0,
      endedAt: '2026-06-01T11:05:30.000Z',
      durationSeconds: 3930,
      volumeKg: 640,
      setCount: 1,
      exerciseCount: 1,
      records: [],
    });
    expect(await getActiveWorkout(db)).toBeNull();
    expect(await db.all('SELECT weight_kg, reps FROM sets ORDER BY position')).toEqual([
      { weight_kg: 40, reps: 10 },
      { weight_kg: 80, reps: 8 },
    ]);
    expect(await db.all('SELECT exercise_id FROM workout_exercises')).toEqual([{ exercise_id: BENCH }]);
  });

  test('with no completed set deletes the workout and returns null', async () => {
    const id = await startWorkout(db, { now: T0 });
    await addSet(db, await addExercise(db, id, BENCH), { weightKg: 80, reps: 8 });
    expect(await finishWorkout(db, id, T1)).toBeNull();
    expect(await db.all('SELECT id FROM workouts')).toEqual([]);
  });

  test('reports the PRs beaten in this workout', async () => {
    await logWorkout(db, '2026-05-01T10:00:00.000Z', [[BENCH, [[60, 5]]]]);
    const id = await startWorkout(db, { now: T0 });
    const we = await addExercise(db, id, BENCH);
    const setId = await addSet(db, we, { weightKg: 62.5, reps: 5 });
    await completeSet(db, setId, T0);
    const summary = await finishWorkout(db, id, T1);
    expect(summary?.records).toEqual([
      { exerciseId: BENCH, exerciseName: 'Barbell Bench Press - Medium Grip', setId, kind: 'heaviest', weightKg: 62.5, reps: 5 },
      { exerciseId: BENCH, exerciseName: 'Barbell Bench Press - Medium Grip', setId, kind: 'e1rm', weightKg: 62.5, reps: 5 },
    ]);
  });
});

describe('discardWorkout', () => {
  test('deletes the workout with its exercises and sets', async () => {
    const id = await startWorkout(db, { now: T0 });
    await completeSet(db, await addSet(db, await addExercise(db, id, BENCH), { weightKg: 60, reps: 5 }), T0);
    await discardWorkout(db, id);
    expect(await getActiveWorkout(db)).toBeNull();
    expect(await db.all('SELECT id FROM sets')).toEqual([]);
    expect(await db.all('SELECT id FROM workout_exercises')).toEqual([]);
  });
});

describe('lastPerformance', () => {
  test('returns the valid sets of the most recent finished session before the date, in position order', async () => {
    await logWorkout(db, '2026-05-01T10:00:00.000Z', [[BENCH, [[50, 10]]]]);
    await logWorkout(db, '2026-05-20T10:00:00.000Z', [[BENCH, [[40, 10, true], [80, 8], [82.5, 6]]]]);
    await logWorkout(db, '2026-06-10T10:00:00.000Z', [[BENCH, [[90, 3]]]]); // after beforeIso
    expect(await lastPerformance(db, BENCH, T0)).toEqual([
      { weightKg: 80, reps: 8 },
      { weightKg: 82.5, reps: 6 },
    ]);
  });

  test('skips sessions that did not include the exercise', async () => {
    await logWorkout(db, '2026-05-01T10:00:00.000Z', [[BENCH, [[50, 10]]]]);
    await logWorkout(db, '2026-05-20T10:00:00.000Z', [[SQUAT, [[100, 5]]]]);
    expect(await lastPerformance(db, BENCH, T0)).toEqual([{ weightKg: 50, reps: 10 }]);
  });

  test('ignores the active workout', async () => {
    const id = await startWorkout(db, { now: '2026-05-01T10:00:00.000Z' });
    await completeSet(db, await addSet(db, await addExercise(db, id, BENCH), { weightKg: 60, reps: 5 }), T0);
    expect(await lastPerformance(db, BENCH, T1)).toEqual([]);
  });

  test('is empty for an exercise never done', async () => {
    expect(await lastPerformance(db, FLYES, T0)).toEqual([]);
  });
});
