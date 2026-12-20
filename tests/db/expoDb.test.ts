import Database from 'better-sqlite3';
import type { SQLiteDatabase } from 'expo-sqlite';

import { createExpoDb } from '@/db/Db';

/**
 * Stands in for expo-sqlite's SQLiteDatabase (native, not available under Jest) with the four
 * async methods the adapter uses, backed by a real in-memory SQLite.
 */
function fakeExpoSqlite(): SQLiteDatabase {
  const sqlite = new Database(':memory:');
  const fake = {
    async execAsync(source: string) {
      sqlite.exec(source);
    },
    async runAsync(source: string, params: unknown[]) {
      const info = sqlite.prepare(source).run(...params);
      return { lastInsertRowId: Number(info.lastInsertRowid), changes: info.changes };
    },
    async getAllAsync(source: string, params: unknown[]) {
      return sqlite.prepare(source).all(...params);
    },
    async getFirstAsync(source: string, params: unknown[]) {
      return sqlite.prepare(source).get(...params) ?? null;
    },
  };
  return fake as unknown as SQLiteDatabase;
}

describe('createExpoDb', () => {
  test('run, get and all pass SQL and parameters through', async () => {
    const db = createExpoDb(fakeExpoSqlite());
    await db.run('CREATE TABLE t (k TEXT, v INTEGER)');
    await db.run('INSERT INTO t (k, v) VALUES (?, ?)', ['a', 1]);
    await db.run('INSERT INTO t (k, v) VALUES (?, ?)', ['b', 2]);
    expect(await db.get('SELECT v FROM t WHERE k = ?', ['b'])).toEqual({ v: 2 });
    expect(await db.all('SELECT k FROM t ORDER BY k')).toEqual([{ k: 'a' }, { k: 'b' }]);
  });

  test('get returns null when there is no row', async () => {
    const db = createExpoDb(fakeExpoSqlite());
    await db.run('CREATE TABLE t (k TEXT)');
    expect(await db.get('SELECT k FROM t')).toBeNull();
  });

  test('transaction rolls back on error', async () => {
    const db = createExpoDb(fakeExpoSqlite());
    await db.run('CREATE TABLE t (k TEXT)');
    await expect(
      db.transaction(async () => {
        await db.run("INSERT INTO t (k) VALUES ('x')");
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await db.all('SELECT k FROM t')).toEqual([]);
  });
});
