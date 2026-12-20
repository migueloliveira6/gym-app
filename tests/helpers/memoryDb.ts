import Database from 'better-sqlite3';

import { transactionRunner, type Db } from '@/db/Db';
import { migrate } from '@/db/migrations';

/** An in-memory SQLite database behind the app's Db interface, with foreign keys on, not migrated. */
export function openMemoryDb(): Db {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');

  return {
    async run(sql, params = []) {
      const stmt = sqlite.prepare(sql);
      // better-sqlite3 refuses run() on statements that return rows (some PRAGMAs do).
      if (stmt.reader) stmt.all(...params);
      else stmt.run(...params);
    },
    async all<T>(sql: string, params: unknown[] = []) {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    async get<T>(sql: string, params: unknown[] = []) {
      return (sqlite.prepare(sql).get(...params) ?? null) as T | null;
    },
    transaction: transactionRunner(async (sql) => {
      sqlite.exec(sql);
    }),
  };
}

/** An in-memory database, already migrated. */
export async function createMemoryDb(): Promise<Db> {
  const db = openMemoryDb();
  await migrate(db);
  return db;
}
