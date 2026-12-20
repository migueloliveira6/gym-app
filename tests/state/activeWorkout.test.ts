import type { Db } from '@/db/Db';
import { createRoutine } from '@/db/repos/routines';
import { getActiveWorkout, lastPerformance } from '@/db/repos/workouts';
import { createActiveWorkoutStore } from '@/state/activeWorkout';

import { BENCH, createSeededDb, FLYES, SQUAT } from '../helpers/fixtures';

let db: Db;
let tick = 0;
const clock = () => new Date(Date.UTC(2026, 5, 1, 10, 0, tick++)).toISOString();

beforeEach(async () => {
  db = await createSeededDb();
  tick = 0;
});

async function routineWithTwoExercises() {
  return createRoutine(db, {
    name: 'Push',
    items: [
      { exerciseId: BENCH, targetSets: 2, targetReps: 8, restSeconds: 120 },
      { exerciseId: FLYES, targetSets: 1, targetReps: 12, restSeconds: 60 },
    ],
  });
}

test('a new store over the same database resumes exactly the same workout', async () => {
  const a = createActiveWorkoutStore(db, clock);
  await a.getState().start({ routineId: await routineWithTwoExercises() });
  const [bench, flyes] = a.getState().workout!.exercises;
  await a.getState().updateSet(bench.sets[0].id, { weightKg: 80, reps: 8 });
  await a.getState().completeSet(bench.sets[0].id);
  await a.getState().addSet(bench.id);
  await a.getState().updateSet(flyes.sets[0].id, { weightKg: 14, isWarmup: true });
  await a.getState().addExercise(SQUAT);
  await a.getState().moveExercise(flyes.id, 1);
  await a.getState().updateNote(bench.id, 'Pausa no peito');

  const b = createActiveWorkoutStore(db, clock);
  await b.getState().load();

  expect(b.getState().workout).toEqual(a.getState().workout);
  expect(b.getState().workout).toEqual(await getActiveWorkout(db));
  expect(b.getState().workout?.exercises.map((e) => e.exerciseId)).toEqual([BENCH, SQUAT, FLYES]);
  expect(b.getState().workout?.exercises[0].sets.map((s) => [s.weightKg, s.reps, s.completedAt !== null])).toEqual([
    [80, 8, true],
    [0, 0, false],
    [0, 0, false], // copied from the set before it, the routine's empty second set
  ]);
});

test('every change is in the database before the store shows it', async () => {
  const store = createActiveWorkoutStore(db, clock);
  const checks: Promise<void>[] = [];
  store.subscribe((state) => {
    const shown = state.workout;
    checks.push(getActiveWorkout(db).then((saved) => expect(shown).toEqual(saved)));
  });

  await store.getState().start({});
  await store.getState().addExercise(BENCH);
  const weId = store.getState().workout!.exercises[0].id;
  await store.getState().addSet(weId, { weightKg: 60, reps: 5 });
  const setId = store.getState().workout!.exercises[0].sets[0].id;
  await store.getState().completeSet(setId);
  await store.getState().uncompleteSet(setId);
  await store.getState().removeSet(setId);
  await store.getState().removeExercise(weId);

  expect(checks.length).toBeGreaterThanOrEqual(7);
  await Promise.all(checks);
});

test('loads the previous session of each exercise for the "Anterior" column', async () => {
  const first = createActiveWorkoutStore(db, clock);
  await first.getState().start({});
  await first.getState().addExercise(BENCH);
  const weId = first.getState().workout!.exercises[0].id;
  await first.getState().addSet(weId, { weightKg: 80, reps: 8 });
  await first.getState().completeSet(first.getState().workout!.exercises[0].sets[0].id);
  await first.getState().finish();

  const store = createActiveWorkoutStore(db, clock);
  await store.getState().start({});
  await store.getState().addExercise(BENCH);
  const startedAt = store.getState().workout!.startedAt;
  expect(store.getState().previous[BENCH]).toEqual(await lastPerformance(db, BENCH, startedAt));
  expect(store.getState().previous[BENCH]).toEqual([{ weightKg: 80, reps: 8 }]);
});

test('finish clears the workout and keeps the summary', async () => {
  const store = createActiveWorkoutStore(db, clock);
  await store.getState().start({});
  await store.getState().addExercise(BENCH);
  await store.getState().addSet(store.getState().workout!.exercises[0].id, { weightKg: 60, reps: 5 });
  await store.getState().completeSet(store.getState().workout!.exercises[0].sets[0].id);
  const summary = await store.getState().finish();
  expect(summary?.volumeKg).toBe(300);
  expect(store.getState().workout).toBeNull();
  expect(store.getState().lastSummary).toEqual(summary);
});

test('discard removes the workout', async () => {
  const store = createActiveWorkoutStore(db, clock);
  await store.getState().start({});
  await store.getState().discard();
  expect(store.getState().workout).toBeNull();
  expect(await getActiveWorkout(db)).toBeNull();
});

test('a failed change leaves the store as it was', async () => {
  const store = createActiveWorkoutStore(db, clock);
  await store.getState().start({});
  await store.getState().addExercise(BENCH);
  await store.getState().addSet(store.getState().workout!.exercises[0].id, { weightKg: 60, reps: 5 });
  const before = store.getState().workout;
  await expect(store.getState().updateSet(before!.exercises[0].sets[0].id, { weightKg: 5000 })).rejects.toThrow('invalid_set');
  expect(store.getState().workout).toBe(before);
});
