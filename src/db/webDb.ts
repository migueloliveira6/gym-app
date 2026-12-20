import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';

import { transactionRunner, type Db } from './Db';
import { migrate } from './migrations';

/**
 * The web version of the database: SQLite compiled to WebAssembly (sql.js), kept in memory and
 * saved whole to a byte store after every change. In the browser the store is IndexedDB; in tests
 * it is memory. Repositories and migrations are the same as on Android.
 */

/** Where the database file is kept between visits. */
export type ByteStore = {
  load(): Promise<Uint8Array | null>;
  save(bytes: Uint8Array): Promise<void>;
};

export type WebDbOptions = {
  /** Default: memory only (nothing survives a reload). The app passes indexedDbStore(). */
  store?: ByteStore;
  /** URL of sql.js's .wasm file in the browser. In Node, sql.js finds its own file. */
  wasmUrl?: string;
};

export function memoryStore(): ByteStore {
  let saved: Uint8Array | null = null;
  return {
    async load() {
      return saved;
    },
    async save(bytes) {
      saved = bytes;
    },
  };
}

/** Keeps the database file in the browser's IndexedDB, under one key. */
export function indexedDbStore(name = 'treino', key = 'gym.db'): ByteStore {
  const FILES = 'files';
  let opening: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(FILES);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }));
  return {
    async load() {
      const idb = await open();
      return new Promise((resolve, reject) => {
        const request = idb.transaction(FILES).objectStore(FILES).get(key);
        request.onsuccess = () => resolve((request.result as Uint8Array | undefined) ?? null);
        request.onerror = () => reject(request.error);
      });
    },
    async save(bytes) {
      const idb = await open();
      return new Promise((resolve, reject) => {
        const tx = idb.transaction(FILES, 'readwrite');
        tx.objectStore(FILES).put(bytes, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
  };
}

let loadingSqlJs: Promise<SqlJsStatic> | null = null;

/** Opens the database from the store (or empty), with foreign keys on, not migrated. */
export async function openWebDb({ store = memoryStore(), wasmUrl }: WebDbOptions = {}): Promise<Db> {
  loadingSqlJs ??= initSqlJs(wasmUrl ? { locateFile: () => wasmUrl } : undefined);
  const SQL = await loadingSqlJs;
  const saved = await store.load();
  const sqlite: Database = saved ? new SQL.Database(saved) : new SQL.Database();
  sqlite.run('PRAGMA foreign_keys = ON');

  let depth = 0; // > 0 while inside a transaction: save once, at its end
  let changed = false;

  async function saveIfChanged() {
    if (depth > 0 || !changed) return;
    changed = false;
    const bytes = sqlite.export();
    sqlite.run('PRAGMA foreign_keys = ON'); // export() closes and reopens the database, which resets it
    await store.save(bytes);
  }

  function rows<T>(sql: string, params: unknown[] = []): T[] {
    const stmt = sqlite.prepare(sql);
    try {
      stmt.bind(params as SqlValue[]);
      const result: T[] = [];
      while (stmt.step()) result.push(stmt.getAsObject() as T);
      return result;
    } finally {
      stmt.free();
    }
  }

  const runTransaction = transactionRunner(async (sql) => {
    sqlite.exec(sql);
  });

  return {
    async run(sql, params = []) {
      sqlite.run(sql, params as SqlValue[]);
      changed = true;
      await saveIfChanged();
    },
    async all<T>(sql: string, params?: unknown[]) {
      return rows<T>(sql, params);
    },
    async get<T>(sql: string, params?: unknown[]) {
      return rows<T>(sql, params)[0] ?? null;
    },
    async transaction<T>(fn: () => Promise<T>): Promise<T> {
      depth++;
      try {
        return await runTransaction(fn);
      } finally {
        depth--;
        await saveIfChanged();
      }
    },
  };
}

/** Opens and migrates the web database. */
export async function createWebDb(options: WebDbOptions = {}): Promise<Db> {
  const db = await openWebDb(options);
  await migrate(db);
  return db;
}
