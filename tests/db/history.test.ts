import type { Db } from '@/db/Db';
import {
  bestE1rmByExercise,
  bestE1rmBySession,
  deleteWorkout,
  exerciseHistory,
  exerciseSessions,
  getWorkoutDetail,
  lastDoneByExercise,
  lastDoneByRoutine,
  listWorkouts,
  monthTotals,
  removeHistorySet,
  trainingDays,
} from '@/db/repos/history';
import { createRoutine, deleteRoutine } from '@/db/repos/routines';
import { addExercise, addSet, completeSet, finishWorkout, startWorkout } from '@/db/repos/workouts';
import { findRecords } from '@/domain/records';

import { BENCH, createSeededDb, FLYES, PULLUPS, SQUAT } from '../helpers/fixtures';

let db: Db;
beforeEach(async () => {
  db = await createSeededDb();
});

type Set = [weightKg: number, reps: number, opts?: { warmup?: boolean; done?: boolean }];

/** Logs and finishes a workout started at `startedAt` (ISO), one block per entry, sets 1 minute apart. */
async function logWorkout(startedAt: string, blocks: [exerciseId: string, sets: Set[]][], name?: string) {
  const id = await startWorkout(db, { name, now: startedAt });
  let minute = 0;
  for (const [exerciseId, sets] of blocks) {
    const weId = await addExercise(db, id, exerciseId);
    for (const [weightKg, reps, opts] of sets) {
      const setId = await addSet(db, weId, { weightKg, reps, isWarmup: opts?.warmup ?? false });
      if (opts?.done !== false) await completeSet(db, setId, new Date(Date.parse(startedAt) + ++minute * 60_000).toISOString());
    }
  }
  await finishWorkout(db, id, new Date(Date.parse(startedAt) + 3_600_000).toISOString());
  return id;
}

const countSets = async () => (await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sets'))!.n;

describe('listWorkouts', () => {
  test('lists finished workouts only, newest first', async () => {
    const older = await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[60, 5]]]], 'Push A');
    const newer = await logWorkout('2026-06-03T10:00:00Z', [[SQUAT, [[100, 5]]]], 'Pernas');
    await startWorkout(db, { now: '2026-06-04T10:00:00Z' }); // active, not in the history

    expect((await listWorkouts(db)).map((w) => w.id)).toEqual([newer, older]);
  });

  test('pages with limit and beforeIso', async () => {
    const a = await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[60, 5]]]]);
    const b = await logWorkout('2026-06-02T10:00:00Z', [[BENCH, [[60, 5]]]]);
    const c = await logWorkout('2026-06-03T10:00:00Z', [[BENCH, [[60, 5]]]]);

    const first = await listWorkouts(db, { limit: 2 });
    expect(first.map((w) => w.id)).toEqual([c, b]);
    const next = await listWorkouts(db, { limit: 2, beforeIso: first.at(-1)!.startedAt });
    expect(next.map((w) => w.id)).toEqual([a]);
  });

  test('each item has what the list shows', async () => {
    await logWorkout('2026-06-01T10:00:00Z', [
      [BENCH, [[40, 10, { warmup: true }], [80, 5], [80, 5]]],
      [FLYES, [[14, 12]]],
    ], 'Push A');

    expect((await listWorkouts(db))[0]).toMatchObject({
      name: 'Push A',
      startedAt: '2026-06-01T10:00:00Z',
      endedAt: '2026-06-01T11:00:00.000Z',
      durationSeconds: 3600,
      volumeKg: 80 * 5 * 2 + 14 * 12,
      setCount: 3,
      exerciseNames: ['Barbell Bench Press - Medium Grip', 'Dumbbell Flyes'],
    });
  });
});

describe('getWorkoutDetail', () => {
  test('has every block and set in order', async () => {
    const id = await logWorkout('2026-06-01T10:00:00Z', [
      [SQUAT, [[60, 5, { warmup: true }], [100, 5]]],
      [BENCH, [[80, 8]]],
    ]);
    const detail = await getWorkoutDetail(db, id);

    expect(detail?.exercises.map((e) => e.exerciseName)).toEqual(['Barbell Squat', 'Barbell Bench Press - Medium Grip']);
    expect(detail?.exercises[0].sets.map((s) => [s.weightKg, s.reps, s.isWarmup])).toEqual([
      [60, 5, true],
      [100, 5, false],
    ]);
    expect(detail?.volumeKg).toBe(100 * 5 + 80 * 8);
  });

  test('returns null for an unknown workout', async () => {
    expect(await getWorkoutDetail(db, 'nope')).toBeNull();
  });
});

describe('deleteWorkout', () => {
  test('removes its sets, and its PRs stop counting', async () => {
    await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[80, 5]]]]);
    const prWorkout = await logWorkout('2026-06-08T10:00:00Z', [[BENCH, [[90, 5]]]]);
    const prSets = (await getWorkoutDetail(db, prWorkout))!.exercises[0].sets.map((s) => s.id);
    expect(findRecords(await exerciseHistory(db, BENCH)).map((r) => r.setId)).toEqual([prSets[0], prSets[0]]);

    await deleteWorkout(db, prWorkout);

    expect(await countSets()).toBe(1);
    expect(await getWorkoutDetail(db, prWorkout)).toBeNull();
    expect(findRecords(await exerciseHistory(db, BENCH))).toEqual([]);
  });
});

describe('removeHistorySet', () => {
  test('removes a set, and the exercise too once it has no sets left', async () => {
    const id = await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[80, 5], [80, 5]]], [SQUAT, [[100, 5]]]]);
    const [bench, squat] = (await getWorkoutDetail(db, id))!.exercises;

    await removeHistorySet(db, bench.sets[0].id);
    expect((await getWorkoutDetail(db, id))!.exercises[0].sets).toHaveLength(1);

    await removeHistorySet(db, squat.sets[0].id);
    expect((await getWorkoutDetail(db, id))!.exercises.map((e) => e.exerciseId)).toEqual([BENCH]);
  });
});

describe('exerciseHistory', () => {
  test('returns each set once, even with the exercise twice in one workout', async () => {
    await logWorkout('2026-06-01T10:00:00Z', [
      [BENCH, [[80, 5], [80, 5]]],
      [FLYES, [[14, 12]]],
      [BENCH, [[70, 8]]],
    ]);
    const sets = await exerciseHistory(db, BENCH);

    expect(sets).toHaveLength(3);
    expect(new Set(sets.map((s) => s.setId)).size).toBe(3);
    expect(sets.map((s) => s.weightKg)).toEqual([80, 80, 70]); // in the order they were done
  });

  test('leaves out the workout in progress', async () => {
    const id = await startWorkout(db, { now: '2026-06-01T10:00:00Z' });
    const weId = await addExercise(db, id, BENCH);
    await completeSet(db, await addSet(db, weId, { weightKg: 80, reps: 5 }), '2026-06-01T10:01:00Z');
    expect(await exerciseHistory(db, BENCH)).toEqual([]);
  });
});

describe('bestE1rmBySession', () => {
  test('one point per session, from valid sets of 12 reps or fewer, in date order', async () => {
    await logWorkout('2026-06-08T10:00:00Z', [[BENCH, [[100, 1, { warmup: true }], [80, 5], [85, 3]]]]);
    await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[60, 15], [70, 10]]]]);
    await logWorkout('2026-06-04T10:00:00Z', [[BENCH, [[50, 20]]]]); // only > 12 reps: no point

    expect(await bestE1rmBySession(db, BENCH)).toEqual([
      { date: '2026-06-01', e1rm: 93.3 }, // 70 × 10 (60 × 15 has no e1RM)
      { date: '2026-06-08', e1rm: 93.5 }, // 85 × 3 beats 80 × 5 (93.3); the 100 × 1 warm-up does not count
    ]);
  });

  test('ignores sets that were never completed', async () => {
    const id = await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[60, 5]]]]);
    const weId = (await getWorkoutDetail(db, id))!.exercises[0].id;
    await db.run(
      "INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, is_warmup, completed_at) VALUES ('x', ?, 9, 200, 5, 0, NULL)",
      [weId],
    );
    expect(await bestE1rmBySession(db, BENCH)).toEqual([{ date: '2026-06-01', e1rm: 70 }]);
  });
});

describe('exerciseSessions', () => {
  test('groups the sets by workout, newest first', async () => {
    const older = await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[40, 10, { warmup: true }], [80, 5]]]]);
    const newer = await logWorkout('2026-06-08T10:00:00Z', [[BENCH, [[82.5, 5]]], [BENCH, [[70, 8]]]]);

    const sessions = await exerciseSessions(db, BENCH);
    expect(sessions.map((s) => s.workoutId)).toEqual([newer, older]);
    expect(sessions[0].sets.map((s) => [s.weightKg, s.reps])).toEqual([
      [82.5, 5],
      [70, 8],
    ]);
    expect(sessions[1].sets.map((s) => s.isWarmup)).toEqual([true, false]);
  });
});

describe('trainingDays', () => {
  test('one Lisbon day per finished workout since a date, oldest first', async () => {
    await logWorkout('2026-06-10T10:00:00Z', [[BENCH, [[60, 5]]]]);
    await logWorkout('2026-06-15T23:30:00Z', [[BENCH, [[60, 5]]]]); // 00:30 on the 16th in Lisbon
    await logWorkout('2026-06-16T17:00:00Z', [[SQUAT, [[60, 5]]]]);
    await startWorkout(db, { now: '2026-06-17T10:00:00Z' }); // active: not trained yet

    expect(await trainingDays(db, '2026-06-01')).toEqual(['2026-06-10', '2026-06-16', '2026-06-16']);
    expect(await trainingDays(db, '2026-06-16')).toEqual(['2026-06-16', '2026-06-16']);
  });
});

describe('lastDoneByRoutine', () => {
  test('the start of the last finished workout of each routine', async () => {
    const items = [{ exerciseId: BENCH, targetSets: 1, targetReps: 5, restSeconds: 0 }];
    const push = await createRoutine(db, { name: 'Push', items });
    const pull = await createRoutine(db, { name: 'Pull', items });
    async function train(routineId: string, at: string) {
      const id = await startWorkout(db, { routineId, now: at });
      const { s } = (await db.get<{ s: string }>(
        'SELECT s.id AS s FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id WHERE we.workout_id = ?',
        [id],
      ))!;
      await db.run('UPDATE sets SET weight_kg = 60, reps = 5 WHERE id = ?', [s]);
      await completeSet(db, s, at);
      return id;
    }
    await finishWorkout(db, await train(push, '2026-06-01T10:00:00Z'), '2026-06-01T11:00:00Z');
    await finishWorkout(db, await train(push, '2026-06-08T10:00:00Z'), '2026-06-08T11:00:00Z');
    await logWorkout('2026-06-09T10:00:00Z', [[BENCH, [[60, 5]]]]); // no routine
    await train(pull, '2026-06-10T10:00:00Z'); // still active

    expect(await lastDoneByRoutine(db)).toEqual({ [push]: '2026-06-08T10:00:00Z' });
    await deleteRoutine(db, push);
    expect(await lastDoneByRoutine(db)).toEqual({});
  });
});

describe('monthTotals', () => {
  test('workouts and volume per Lisbon month, newest first', async () => {
    await logWorkout('2025-12-31T23:30:00Z', [[BENCH, [[50, 10]]]]); // still 2025 in Lisbon
    await logWorkout('2026-01-01T00:30:00Z', [[BENCH, [[60, 5]]]]);
    await logWorkout('2026-05-31T23:30:00Z', [[SQUAT, [[40, 10, { warmup: true }], [100, 5]]]]); // 1 June in Lisbon
    await logWorkout('2026-06-10T10:00:00Z', [[SQUAT, [[100, 5]]]]);
    await startWorkout(db, { now: '2026-06-17T10:00:00Z' });

    expect(await monthTotals(db)).toEqual([
      { month: '2026-06', workouts: 2, volumeKg: 1000 },
      { month: '2026-01', workouts: 1, volumeKg: 300 },
      { month: '2025-12', workouts: 1, volumeKg: 500 },
    ]);
  });

  test('nothing without workouts', async () => {
    expect(await monthTotals(db)).toEqual([]);
  });
});

describe('lastDoneByExercise', () => {
  test('the heaviest set of the last finished workout with the exercise, bodyweight ones included', async () => {
    await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[100, 5]]], [PULLUPS, [[0, 8], [0, 10]]]]);
    await logWorkout('2026-06-08T10:00:00Z', [[BENCH, [[90, 1, { warmup: true }], [80, 5], [80, 6], [70, 12]]]]);

    expect(await lastDoneByExercise(db)).toEqual({
      [BENCH]: { startedAt: '2026-06-08T10:00:00Z', weightKg: 80, reps: 6 },
      [PULLUPS]: { startedAt: '2026-06-01T10:00:00Z', weightKg: 0, reps: 10 },
    });
  });

  test('leaves out warm-ups and the workout in progress', async () => {
    await logWorkout('2026-06-01T10:00:00Z', [[FLYES, [[10, 10, { warmup: true }]]]]);
    const active = await startWorkout(db, { now: '2026-06-17T10:00:00Z' });
    const weId = await addExercise(db, active, SQUAT);
    await completeSet(db, await addSet(db, weId, { weightKg: 100, reps: 1 }), '2026-06-17T10:05:00Z');
    expect(await lastDoneByExercise(db)).toEqual({});
  });
});

describe('bestE1rmByExercise', () => {
  test('the best of the valid sets of finished workouts, for the exercises that have one', async () => {
    await logWorkout('2026-06-01T10:00:00Z', [[BENCH, [[120, 5, { warmup: true }], [80, 5], [85, 3]]], [FLYES, [[10, 20]]]]);
    await logWorkout('2026-06-08T10:00:00Z', [[SQUAT, [[100, 1]]]]);
    const active = await startWorkout(db, { now: '2026-06-17T10:00:00Z' });
    const weId = await addExercise(db, active, SQUAT);
    await completeSet(db, await addSet(db, weId, { weightKg: 200, reps: 1 }), '2026-06-17T10:05:00Z');

    expect(await bestE1rmByExercise(db)).toEqual({ [BENCH]: 93.5, [SQUAT]: 100 }); // FLYES: over 12 reps
  });
});
