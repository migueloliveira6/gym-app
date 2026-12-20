import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite';

/** The one database interface every repository uses. Tests put an in-memory SQLite behind it. */
export interface Db {
  run(sql: string, params?: unknown[]): Promise<void>;
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}

/**
 * Builds Db.transaction on top of a function that executes raw SQL. The outermost call uses
 * BEGIN/COMMIT; a transaction started inside another one uses a SAVEPOINT, so a failing inner
 * transaction undoes only its own work. On error everything since the start is rolled back.
 */
export function transactionRunner(exec: (sql: string) => Promise<void>): Db['transaction'] {
  let depth = 0;
  return async function transaction<T>(fn: () => Promise<T>): Promise<T> {
    const savepoint = `sp_${depth}`;
    const outermost = depth === 0;
    await exec(outermost ? 'BEGIN' : `SAVEPOINT ${savepoint}`);
    depth++;
    let result: T;
    try {
      result = await fn();
    } catch (error) {
      depth--;
      await exec(outermost ? 'ROLLBACK' : `ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`);
      throw error;
    }
    depth--;
    await exec(outermost ? 'COMMIT' : `RELEASE ${savepoint}`);
    return result;
  };
}

/** Adapts an expo-sqlite database to Db. Foreign keys are switched on by migrate(). */
export function createExpoDb(sqlite: SQLiteDatabase): Db {
  const bind = (params: unknown[] = []) => params as SQLiteBindValue[];
  return {
    async run(sql, params) {
      await sqlite.runAsync(sql, bind(params));
    },
    all<T>(sql: string, params?: unknown[]) {
      return sqlite.getAllAsync<T>(sql, bind(params));
    },
    get<T>(sql: string, params?: unknown[]) {
      return sqlite.getFirstAsync<T>(sql, bind(params));
    },
    transaction: transactionRunner((sql) => sqlite.execAsync(sql)),
  };
}
