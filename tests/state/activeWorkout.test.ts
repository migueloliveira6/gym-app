import type { Db } from '@/db/Db';
import { createRoutine } from '@/db/repos/routines';
import { getActiveWorkout, lastPerformance } from '@/db/repos/workouts';
import { createActiveWorkoutStore } from '@/state/activeWorkout';

import { fake, resetFake } from '../helpers/fakeNotifications';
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
  await store.getState().addSet(weId);
  const setId = store.getState().workout!.exercises[0].sets[0].id;
  await store.getState().updateSet(setId, { weightKg: 60, reps: 5 });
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
  const setId = first.getState().workout!.exercises[0].sets[0].id;
  await first.getState().updateSet(setId, { weightKg: 80, reps: 8 });
  await first.getState().completeSet(setId);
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
  const setId = store.getState().workout!.exercises[0].sets[0].id;
  await store.getState().updateSet(setId, { weightKg: 60, reps: 5 });
  await store.getState().completeSet(setId);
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
  const before = store.getState().workout;
  await expect(store.getState().updateSet(before!.exercises[0].sets[0].id, { weightKg: 5000 })).rejects.toThrow('invalid_set');
  expect(store.getState().workout).toBe(before);
});

describe('rest timer', () => {
  beforeEach(() => resetFake());

  const savedEndsAt = async () =>
    (await db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'rest_ends_at'"))?.value ?? null;

  /** Starts `store` on a fresh routine workout and completes the first set of exercise `index`. */
  async function completeFirstSet(store: ReturnType<typeof createActiveWorkoutStore>, index: number) {
    const exercise = store.getState().workout!.exercises[index];
    await store.getState().updateSet(exercise.sets[0].id, { weightKg: 20, reps: 10 });
    await store.getState().completeSet(exercise.sets[0].id);
    return store.getState().workout!.exercises[index].sets[0];
  }

  test("✓ starts the rest set for that exercise in the routine", async () => {
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({ routineId: await routineWithTwoExercises() });

    const bench = await completeFirstSet(store, 0);
    expect(store.getState().restEndsAt).toBe(Date.parse(bench.completedAt!) + 120_000);
    expect(await savedEndsAt()).toBe(String(store.getState().restEndsAt));

    const flyes = await completeFirstSet(store, 1);
    expect(store.getState().restEndsAt).toBe(Date.parse(flyes.completedAt!) + 60_000);
    expect(fake.scheduled).toHaveLength(1);
  });

  test('outside a routine, ✓ uses the default rest of 90 s', async () => {
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({});
    await store.getState().addExercise(BENCH);
    const set = await completeFirstSet(store, 0);
    expect(store.getState().restEndsAt).toBe(Date.parse(set.completedAt!) + 90_000);
  });

  test('a rest of 0 s in the routine means no rest', async () => {
    const routineId = await createRoutine(db, {
      name: 'Sem pausa',
      items: [{ exerciseId: BENCH, targetSets: 1, targetReps: 8, restSeconds: 0 }],
    });
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({ routineId });
    await completeFirstSet(store, 0);
    expect(store.getState().restEndsAt).toBeNull();
    expect(fake.scheduled).toHaveLength(0);
  });

  test('a running rest is back after the app restarts', async () => {
    const a = createActiveWorkoutStore(db, clock);
    await a.getState().start({ routineId: await routineWithTwoExercises() });
    await completeFirstSet(a, 0);

    const b = createActiveWorkoutStore(db, clock);
    await b.getState().load();
    expect(a.getState().restEndsAt).toEqual(expect.any(Number));
    expect(b.getState().restEndsAt).toBe(a.getState().restEndsAt);
  });

  test('adjustRest adds or takes 15 s, and skipRest stops the rest', async () => {
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({ routineId: await routineWithTwoExercises() });
    await completeFirstSet(store, 0);
    const endsAt = store.getState().restEndsAt!;

    await store.getState().adjustRest(15);
    expect(store.getState().restEndsAt).toBe(endsAt + 15_000);
    expect(fake.scheduled.map((n) => n.trigger.date)).toEqual([endsAt + 15_000]);

    await store.getState().adjustRest(-15);
    expect(store.getState().restEndsAt).toBe(endsAt);

    await store.getState().skipRest();
    expect(store.getState().restEndsAt).toBeNull();
    expect(fake.scheduled).toHaveLength(0);
    expect(await savedEndsAt()).toBeNull();
  });

  test('taking off more than what is left ends the rest', async () => {
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({ routineId: await routineWithTwoExercises() });
    await completeFirstSet(store, 0);
    await store.getState().adjustRest(-500);
    expect(store.getState().restEndsAt).toBeNull();
    expect(fake.scheduled).toHaveLength(0);
  });

  test.each(['finish', 'discard'] as const)('%s stops the rest', async (action) => {
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({ routineId: await routineWithTwoExercises() });
    await completeFirstSet(store, 0);
    await store.getState()[action]();
    expect(store.getState().restEndsAt).toBeNull();
    expect(fake.scheduled).toHaveLength(0);
    expect(await savedEndsAt()).toBeNull();
  });
});

describe('what is on screen', () => {
  async function started() {
    const store = createActiveWorkoutStore(db, clock);
    await store.getState().start({ routineId: await routineWithTwoExercises() });
    return store;
  }

  test('adding an exercise gives it an empty first set and goes to it', async () => {
    const store = await started();
    await store.getState().addExercise(SQUAT);
    const squat = store.getState().workout!.exercises[2];
    expect(squat.sets.map((s) => [s.weightKg, s.reps, s.completedAt])).toEqual([[0, 0, null]]);
    expect(store.getState().chosen).toEqual({ exerciseId: squat.id });
    expect((await getActiveWorkout(db))!.exercises[2].sets).toHaveLength(1);
  });

  test('✓ goes back to following the workout', async () => {
    const store = await started();
    const [bench, flyes] = store.getState().workout!.exercises;
    store.getState().choose({ exerciseId: flyes.id });
    await store.getState().updateSet(bench.sets[1].id, { weightKg: 80, reps: 8 });
    expect(store.getState().chosen).toEqual({ exerciseId: flyes.id });
    await store.getState().completeSet(bench.sets[1].id);
    expect(store.getState().chosen).toBeNull();
  });

  test('a new workout starts with nothing chosen', async () => {
    const store = await started();
    store.getState().choose({ exerciseId: store.getState().workout!.exercises[1].id });
    await store.getState().discard();
    await store.getState().start({});
    expect(store.getState().chosen).toBeNull();
  });
});
