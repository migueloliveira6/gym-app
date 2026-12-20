import { Asset } from 'expo-asset';
import sqlJsWasm from 'sql.js/dist/sql-wasm-browser.wasm';

import seedJson from '../../assets/exercises.json';

import type { Db } from './Db';
import { seedExercises, type SeedExercise } from './repos/exercises';
import { createWebDb, indexedDbStore } from './webDb';

let opening: Promise<Db> | null = null;

/** The web version of openAppDb.ts: sql.js saved in IndexedDB instead of expo-sqlite. */
export function openAppDb(): Promise<Db> {
  opening ??= (async () => {
    await holdTabLock();
    navigator.storage?.persist?.().catch(() => undefined); // ask the browser not to clear the data
    const wasmUrl = Asset.fromModule(sqlJsWasm).uri;
    const db = await createWebDb({ store: indexedDbStore(), wasmUrl });
    await seedExercises(db, seedJson as SeedExercise[]);
    return db;
  })();
  return opening;
}

/**
 * Only one tab may have the data open: each tab keeps its own copy in memory, so two tabs would
 * overwrite each other's changes. The lock is held until the tab closes.
 */
function holdTabLock(): Promise<void> {
  if (!navigator.locks) return Promise.resolve();
  return new Promise((resolve, reject) => {
    navigator.locks.request('treino-db', { ifAvailable: true }, (lock) => {
      if (!lock) {
        reject(new Error('A app já está aberta noutro separador. Fecha esse separador e recarrega esta página.'));
        return undefined;
      }
      resolve();
      return new Promise<void>(() => undefined);
    });
  });
}
