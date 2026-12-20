import type { Db } from '@/db/Db';
import { archiveExercise } from '@/db/repos/exercises';
import {
  createRoutine,
  deleteRoutine,
  getRoutine,
  listRoutines,
  updateRoutine,
  type RoutineItemInput,
} from '@/db/repos/routines';

import { BENCH, createSeededDb, FLYES, PULLUPS, SQUAT } from '../helpers/fixtures';

const item = (exerciseId: string, over: Partial<RoutineItemInput> = {}): RoutineItemInput => ({
  exerciseId,
  targetSets: 3,
  targetReps: 10,
  restSeconds: 90,
  ...over,
});

let db: Db;
beforeEach(async () => {
  db = await createSeededDb();
});

describe('createRoutine and getRoutine', () => {
  test('reading back preserves the order of the exercises and their targets', async () => {
    const id = await createRoutine(db, {
      name: 'Push',
      items: [item(SQUAT, { targetSets: 5, targetReps: 5, restSeconds: 180 }), item(BENCH), item(FLYES, { targetReps: 12 })],
    });
    const routine = await getRoutine(db, id);
    expect(routine?.name).toBe('Push');
    expect(routine?.items.map((i) => [i.exerciseId, i.targetSets, i.targetReps, i.restSeconds])).toEqual([
      [SQUAT, 5, 5, 180],
      [BENCH, 3, 10, 90],
      [FLYES, 3, 12, 90],
    ]);
    expect(routine?.items.map((i) => i.exerciseName)).toEqual([
      'Barbell Squat',
      'Barbell Bench Press - Medium Grip',
      'Dumbbell Flyes',
    ]);
  });

  test('the same exercise can appear twice', async () => {
    const id = await createRoutine(db, { name: 'Supersérie', items: [item(BENCH), item(FLYES), item(BENCH)] });
    expect((await getRoutine(db, id))?.items.map((i) => i.exerciseId)).toEqual([BENCH, FLYES, BENCH]);
  });

  test('trims the name', async () => {
    const id = await createRoutine(db, { name: '  Pernas  ', items: [] });
    expect((await getRoutine(db, id))?.name).toBe('Pernas');
  });

  test('an unknown routine reads as null', async () => {
    expect(await getRoutine(db, 'nope')).toBeNull();
  });

  test('an archived exercise keeps its name in the routine', async () => {
    const id = await createRoutine(db, { name: 'Costas', items: [item(PULLUPS)] });
    await archiveExercise(db, PULLUPS);
    expect((await getRoutine(db, id))?.items[0].exerciseName).toBe('Pullups');
  });
});

describe('validation', () => {
  test('an empty name throws invalid_name', async () => {
    await expect(createRoutine(db, { name: '   ', items: [] })).rejects.toThrow('invalid_name');
  });

  test.each([0, 21, 2.5])('targetSets %p throws invalid_target_sets', async (targetSets) => {
    await expect(createRoutine(db, { name: 'X', items: [item(BENCH, { targetSets })] })).rejects.toThrow(
      'invalid_target_sets',
    );
  });

  test.each([1, 20])('targetSets %p is accepted', async (targetSets) => {
    await expect(createRoutine(db, { name: 'X', items: [item(BENCH, { targetSets })] })).resolves.toEqual(
      expect.any(String),
    );
  });

  test.each([0, 101])('targetReps %p throws invalid_target_reps', async (targetReps) => {
    await expect(createRoutine(db, { name: 'X', items: [item(BENCH, { targetReps })] })).rejects.toThrow(
      'invalid_target_reps',
    );
  });

  test.each([-1, 3601])('restSeconds %p throws invalid_rest_seconds', async (restSeconds) => {
    await expect(createRoutine(db, { name: 'X', items: [item(BENCH, { restSeconds })] })).rejects.toThrow(
      'invalid_rest_seconds',
    );
  });

  test('a failed update leaves the routine as it was', async () => {
    const id = await createRoutine(db, { name: 'Push', items: [item(BENCH)] });
    await expect(updateRoutine(db, id, { name: 'Push', items: [item(SQUAT), item(FLYES, { targetSets: 0 })] })).rejects.toThrow(
      'invalid_target_sets',
    );
    expect((await getRoutine(db, id))?.items.map((i) => i.exerciseId)).toEqual([BENCH]);
  });
});

describe('updateRoutine', () => {
  test('replaces the name and the items', async () => {
    const id = await createRoutine(db, { name: 'Push', items: [item(BENCH), item(FLYES)] });
    await updateRoutine(db, id, { name: 'Pernas', items: [item(SQUAT, { targetSets: 4 })] });
    const routine = await getRoutine(db, id);
    expect(routine?.name).toBe('Pernas');
    expect(routine?.items.map((i) => [i.exerciseId, i.targetSets])).toEqual([[SQUAT, 4]]);
  });
});

describe('listRoutines', () => {
  test('lists routines by name with their exercise names in order', async () => {
    await createRoutine(db, { name: 'Pull', items: [item(PULLUPS)] });
    await createRoutine(db, { name: 'legs', items: [item(SQUAT)] });
    await createRoutine(db, { name: 'Push', items: [item(BENCH), item(FLYES)] });
    const list = await listRoutines(db);
    expect(list.map((r) => r.name)).toEqual(['legs', 'Pull', 'Push']);
    expect(list[2].exerciseNames).toEqual(['Barbell Bench Press - Medium Grip', 'Dumbbell Flyes']);
  });

  test('a routine with no exercises lists with an empty name list', async () => {
    await createRoutine(db, { name: 'Vazia', items: [] });
    expect((await listRoutines(db))[0].exerciseNames).toEqual([]);
  });
});

describe('deleteRoutine', () => {
  test('removes the routine and its items', async () => {
    const id = await createRoutine(db, { name: 'Push', items: [item(BENCH)] });
    await deleteRoutine(db, id);
    expect(await getRoutine(db, id)).toBeNull();
    expect(await db.all('SELECT id FROM routine_exercises')).toEqual([]);
  });

  test('keeps past workouts and sets their routine_id to NULL', async () => {
    const id = await createRoutine(db, { name: 'Push', items: [item(BENCH)] });
    await db.run(
      "INSERT INTO workouts (id, routine_id, name, started_at, ended_at) VALUES ('w1', ?, 'Push', '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z')",
      [id],
    );
    await deleteRoutine(db, id);
    expect(await db.all('SELECT id, routine_id, name FROM workouts')).toEqual([{ id: 'w1', routine_id: null, name: 'Push' }]);
  });
});
