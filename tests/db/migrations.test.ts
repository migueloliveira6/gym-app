import type { Db } from '@/db/Db';
import { migrate } from '@/db/migrations';
import { createWebDb, openWebDb } from '@/db/webDb';

import { createMemoryDb, openMemoryDb } from '../helpers/memoryDb';

const TABLES = [
  'bodyweight_log',
  'coach_plans',
  'exercises',
  'routine_exercises',
  'routines',
  'sets',
  'settings',
  'workout_exercises',
  'workouts',
];

const userVersion = async (db: Db) => (await db.get<{ user_version: number }>('PRAGMA user_version'))?.user_version;

async function insertWorkout(db: Db, id: string, endedAt: string | null, routineId: string | null = null) {
  await db.run('INSERT INTO workouts (id, routine_id, name, started_at, ended_at) VALUES (?, ?, ?, ?, ?)', [
    id,
    routineId,
    'Treino',
    '2026-06-01T10:00:00Z',
    endedAt,
  ]);
}

/** Every engine behind Db: better-sqlite3 (tests) and sql.js (the web app). [name, open unmigrated, open migrated] */
const ENGINES: [string, () => Promise<Db>, () => Promise<Db>][] = [
  ['better-sqlite3', async () => openMemoryDb(), createMemoryDb],
  ['sql.js (web)', () => openWebDb(), () => createWebDb()],
];

describe.each(ENGINES)('%s', (_engine, open, create) => {
  describe('migrate', () => {
    test('creates the nine tables', async () => {
      const db = await open();
      await migrate(db);
      const rows = await db.all<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      );
      expect(rows.map((r) => r.name)).toEqual(TABLES);
    });

    test('running twice does not fail and leaves user_version = 2', async () => {
      const db = await open();
      await migrate(db);
      await migrate(db);
      expect(await userVersion(db)).toBe(2);
    });

    test('a database of version 1 gains the coach plans and keeps its data', async () => {
      const db = await open();
      await migrate(db);
      await db.run('DROP TABLE coach_plans');
      await db.run('PRAGMA user_version = 1');
      await insertWorkout(db, 'w1', '2026-06-01T11:00:00Z');
      await migrate(db);
      expect(await db.all('SELECT id FROM workouts')).toEqual([{ id: 'w1' }]);
      expect(await db.all('SELECT id FROM coach_plans')).toEqual([]);
    });

    test('foreign keys are on: a set pointing at a missing workout exercise fails', async () => {
      const db = await create();
      await expect(
        db.run('INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps) VALUES (?, ?, 0, 60, 5)', [
          's1',
          'missing',
        ]),
      ).rejects.toThrow(/FOREIGN KEY/);
    });

    test('only one workout can be active (ended_at NULL)', async () => {
      const db = await create();
      await insertWorkout(db, 'w1', null);
      await expect(insertWorkout(db, 'w2', null)).rejects.toThrow(/UNIQUE/);
    });

    test('any number of finished workouts can sit beside the active one', async () => {
      const db = await create();
      await insertWorkout(db, 'w1', null);
      await insertWorkout(db, 'w2', '2026-06-01T11:00:00Z');
      await insertWorkout(db, 'w3', '2026-06-02T11:00:00Z');
      expect(await db.all('SELECT id FROM workouts')).toHaveLength(3);
    });

    test('deleting a routine sets workouts.routine_id to NULL and keeps the workout', async () => {
      const db = await create();
      await db.run("INSERT INTO routines (id, name, created_at) VALUES ('r1', 'Push', '2026-06-01T09:00:00Z')");
      await insertWorkout(db, 'w1', '2026-06-01T11:00:00Z', 'r1');
      await db.run("DELETE FROM routines WHERE id = 'r1'");
      expect(await db.get('SELECT id, routine_id FROM workouts')).toEqual({ id: 'w1', routine_id: null });
    });
  });

  describe('Db.transaction', () => {
    const count = async (db: Db) => (await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM settings'))?.n;

    test('commits and returns the callback result', async () => {
      const db = await create();
      const result = await db.transaction(async () => {
        await db.run("INSERT INTO settings (key, value) VALUES ('a', '1')");
        return 'done';
      });
      expect(result).toBe('done');
      expect(await count(db)).toBe(1);
    });

    test('rolls everything back when the callback throws', async () => {
      const db = await create();
      await expect(
        db.transaction(async () => {
          await db.run("INSERT INTO settings (key, value) VALUES ('a', '1')");
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      expect(await count(db)).toBe(0);
    });

    test('a failing nested transaction rolls back only its own work', async () => {
      const db = await create();
      await db.transaction(async () => {
        await db.run("INSERT INTO settings (key, value) VALUES ('outer', '1')");
        await db
          .transaction(async () => {
            await db.run("INSERT INTO settings (key, value) VALUES ('inner', '1')");
            throw new Error('inner failed');
          })
          .catch(() => undefined);
      });
      expect(await db.all('SELECT key FROM settings')).toEqual([{ key: 'outer' }]);
    });
  });
});
