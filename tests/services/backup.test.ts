import type { Db } from '@/db/Db';
import { setBodyweight } from '@/db/repos/bodyweight';
import { latestCoachPlan, saveCoachPlan } from '@/db/repos/coachPlans';
import { createExercise } from '@/db/repos/exercises';
import { createRoutine } from '@/db/repos/routines';
import { setSetting } from '@/db/repos/settings';
import { addExercise, addSet, completeSet, startWorkout } from '@/db/repos/workouts';
import { exportBackup, exportCsv, importBackup, type BackupV1 } from '@/services/backup';
import { startRest } from '@/services/restTimer';

import { samplePlan } from '../helpers/coachPlan';
import { resetFake } from '../helpers/fakeNotifications';
import { BENCH, createSeededDb, logWorkout, SQUAT } from '../helpers/fixtures';
import { createMemoryDb } from '../helpers/memoryDb';

const TABLES = ['bodyweight_log', 'coach_plans', 'exercises', 'routine_exercises', 'routines', 'sets', 'settings', 'workout_exercises', 'workouts'];

/** A database with something in every table. */
async function populated(): Promise<Db> {
  const db = await createSeededDb();
  await createRoutine(db, { name: 'Push', items: [{ exerciseId: BENCH, targetSets: 3, targetReps: 8, restSeconds: 120 }] });
  await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[40, 10, { warmup: true }], [82.5, 5]]], [SQUAT, [[100, 5]]]], 'Push A');
  await setBodyweight(db, '2026-06-01', 80);
  await setSetting(db, 'sex', 'male');
  await saveCoachPlan(db, samplePlan());
  return db;
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

beforeEach(() => resetFake());

describe('exportBackup / importBackup', () => {
  test('export, then import into a new database, gives equal tables', async () => {
    const backup = await exportBackup(await populated());
    expect(backup.version).toBe(1);
    expect(Object.keys(backup.tables).sort()).toEqual(TABLES);
    expect(backup.tables.sets).toHaveLength(3);

    const target = await createMemoryDb();
    await importBackup(target, clone(backup));
    expect((await exportBackup(target)).tables).toEqual(backup.tables);
  });

  test('a copy made before the coach existed still imports, with no plans', async () => {
    const old = clone(await exportBackup(await populated()));
    delete old.tables.coach_plans;

    const target = await createSeededDb();
    await saveCoachPlan(target, samplePlan());
    await importBackup(target, old);
    expect(await latestCoachPlan(target)).toBeNull();
    expect((await exportBackup(target)).tables).toEqual({ ...old.tables, coach_plans: [] });
  });

  test('a plan that is not readable JSON is refused, nothing changes', async () => {
    const target = await populated();
    const before = await exportBackup(target);
    const bad: BackupV1 = clone(before);
    (bad.tables.coach_plans[0] as { plan_json: string }).plan_json = '{';

    await expect(importBackup(target, bad)).rejects.toThrow('invalid_backup');
    expect((await exportBackup(target)).tables).toEqual(before.tables);
  });

  test('importing replaces everything that was there', async () => {
    const backup = await exportBackup(await populated());
    const target = await createSeededDb();
    await createRoutine(target, { name: 'Outra', items: [] });
    await setBodyweight(target, '2026-07-01', 95);

    await importBackup(target, clone(backup));
    expect((await exportBackup(target)).tables).toEqual(backup.tables);
  });

  test('a rest in progress is not part of the backup', async () => {
    const db = await populated();
    await startRest(db, 90);
    const backup = await exportBackup(db);
    expect(backup.tables.settings).toEqual([{ key: 'sex', value: 'male' }]);
  });

  test('version 2 is refused with invalid_backup and the database is left as it was', async () => {
    const target = await populated();
    const before = await exportBackup(target);
    const backup = { ...clone(before), version: 2 };

    await expect(importBackup(target, backup)).rejects.toThrow('invalid_backup');
    expect((await exportBackup(target)).tables).toEqual(before.tables);
  });

  test.each([
    ['not an object', 'texto'],
    ['null', null],
    ['no tables', { version: 1, exportedAt: '2026-06-01T10:00:00Z' }],
    ['a table missing', { version: 1, exportedAt: '2026-06-01T10:00:00Z', tables: { exercises: [] } }],
    ['a table that is not a list', 'not-a-list'],
  ])('%s is refused, nothing changes', async (label, data) => {
    const target = await populated();
    const before = await exportBackup(target);
    const input = label === 'a table that is not a list' ? { ...clone(before), tables: { ...before.tables, sets: {} } } : data;

    await expect(importBackup(target, input)).rejects.toThrow('invalid_backup');
    expect((await exportBackup(target)).tables).toEqual(before.tables);
  });

  test('a set pointing to a missing workout_exercise is refused without changing anything (one transaction)', async () => {
    const target = await populated();
    const before = await exportBackup(target);
    const bad: BackupV1 = clone(before);
    bad.tables.sets.push({ ...(bad.tables.sets[0] as object), id: 'orphan', workout_exercise_id: 'does-not-exist' });

    await expect(importBackup(target, bad)).rejects.toThrow('invalid_backup');
    expect((await exportBackup(target)).tables).toEqual(before.tables);
  });

  test('a row breaking a rule of the schema (negative weight) is refused', async () => {
    const target = await populated();
    const before = await exportBackup(target);
    const bad: BackupV1 = clone(before);
    (bad.tables.sets[0] as { weight_kg: number }).weight_kg = -5;

    await expect(importBackup(target, bad)).rejects.toThrow('invalid_backup');
    expect((await exportBackup(target)).tables).toEqual(before.tables);
  });
});

describe('exportCsv', () => {
  test('one line per completed set of finished workouts, with the header', async () => {
    const db = await populated();
    const lines = (await exportCsv(db)).trimEnd().split('\n');

    expect(lines[0]).toBe('date,workout,exercise,set,weight_kg,reps,warmup');
    expect(lines.slice(1)).toEqual([
      '2026-06-01,Push A,Barbell Bench Press - Medium Grip,1,40,10,1',
      '2026-06-01,Push A,Barbell Bench Press - Medium Grip,2,82.5,5,0',
      '2026-06-01,Push A,Barbell Squat,1,100,5,0',
    ]);
  });

  test('quotes names with commas or quotes and doubles the quotes', async () => {
    const db = await createSeededDb();
    const custom = await createExercise(db, { name: 'Supino, "pausa"', muscleGroup: 'chest' });
    await logWorkout(db, '2026-06-15T23:30:00Z', [[custom.id, [[60, 5]]]], 'Push "pesado", A');
    const lines = (await exportCsv(db)).trimEnd().split('\n');

    expect(lines[1]).toBe('2026-06-16,"Push ""pesado"", A","Supino, ""pausa""",1,60,5,0');
  });

  test('leaves out the workout in progress and sets never completed', async () => {
    const db = await createSeededDb();
    const id = await startWorkout(db, { now: '2026-06-01T10:00:00Z' });
    const weId = await addExercise(db, id, BENCH);
    await completeSet(db, await addSet(db, weId, { weightKg: 60, reps: 5 }), '2026-06-01T10:01:00Z');
    expect((await exportCsv(db)).trimEnd().split('\n')).toEqual(['date,workout,exercise,set,weight_kg,reps,warmup']);
  });
});
