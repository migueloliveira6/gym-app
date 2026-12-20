import type { Db } from '@/db/Db';
import { seedExercises } from '@/db/repos/exercises';
import { listWorkouts } from '@/db/repos/history';
import { createWebDb, memoryStore, type ByteStore } from '@/db/webDb';

import { BENCH, logWorkout, SMALL_SEED } from '../helpers/fixtures';

/** A store that counts how many times the database was saved. */
function countingStore(): ByteStore & { saves: number } {
  const inner = memoryStore();
  const store = {
    saves: 0,
    load: () => inner.load(),
    async save(bytes: Uint8Array) {
      store.saves++;
      await inner.save(bytes);
    },
  };
  return store;
}

const settings = (db: Db) => db.all<{ key: string; value: string }>('SELECT key, value FROM settings ORDER BY key');

describe('createWebDb (sql.js saved to a byte store)', () => {
  test('what was written is there after opening the database again from the store', async () => {
    const store = memoryStore();
    const first = await createWebDb({ store });
    await first.run("INSERT INTO settings (key, value) VALUES ('sex', 'male')");

    const again = await createWebDb({ store });
    expect(await settings(again)).toEqual([{ key: 'sex', value: 'male' }]);
  });

  test('saves after every write outside a transaction, and once per committed transaction', async () => {
    const store = countingStore();
    const db = await createWebDb({ store });
    const before = store.saves;

    await db.run("INSERT INTO settings (key, value) VALUES ('a', '1')");
    expect(store.saves).toBe(before + 1);

    await db.transaction(async () => {
      await db.run("INSERT INTO settings (key, value) VALUES ('b', '1')");
      await db.run("INSERT INTO settings (key, value) VALUES ('c', '1')");
    });
    expect(store.saves).toBe(before + 2);
  });

  test('reads do not save', async () => {
    const store = countingStore();
    const db = await createWebDb({ store });
    const before = store.saves;
    await db.all('SELECT * FROM settings');
    await db.get('SELECT * FROM settings');
    expect(store.saves).toBe(before);
  });

  test('a transaction that fails leaves nothing behind in the store', async () => {
    const store = memoryStore();
    const db = await createWebDb({ store });
    await expect(
      db.transaction(async () => {
        await db.run("INSERT INTO settings (key, value) VALUES ('a', '1')");
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(await settings(await createWebDb({ store }))).toEqual([]);
  });

  test('foreign keys stay on after a save (sql.js reopens the database to export it)', async () => {
    const db = await createWebDb();
    await db.run("INSERT INTO settings (key, value) VALUES ('a', '1')"); // forces a save
    await expect(
      db.run("INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps) VALUES ('s1', 'missing', 0, 60, 5)"),
    ).rejects.toThrow(/FOREIGN KEY/);
  });

  test('get returns null when there is no row, and null parameters work', async () => {
    const db = await createWebDb();
    expect(await db.get('SELECT * FROM settings WHERE key = ?', ['none'])).toBeNull();
    await db.run('INSERT INTO workouts (id, routine_id, name, started_at) VALUES (?, ?, ?, ?)', [
      'w1',
      null,
      'Treino',
      '2026-06-01T10:00:00Z',
    ]);
    expect(await db.get('SELECT routine_id, ended_at FROM workouts')).toEqual({ routine_id: null, ended_at: null });
  });

  test('the repositories work on it unchanged', async () => {
    const db = await createWebDb();
    await seedExercises(db, SMALL_SEED);
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[80, 5], [85, 3]]]], 'Push');
    const [workout] = await listWorkouts(db);
    expect(workout).toMatchObject({ name: 'Push', setCount: 2, volumeKg: 655 });
  });
});
