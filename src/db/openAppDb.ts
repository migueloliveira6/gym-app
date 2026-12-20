import { openDatabaseAsync } from 'expo-sqlite';

import seedJson from '../../assets/exercises.json';

import { createExpoDb, type Db } from './Db';
import { migrate } from './migrations';
import { seedExercises, type SeedExercise } from './repos/exercises';

let opening: Promise<Db> | null = null;

/** Opens the app's database, migrates it and seeds the exercises. Runs once per app start. */
export function openAppDb(): Promise<Db> {
  opening ??= (async () => {
    const sqlite = await openDatabaseAsync('gym.db');
    await sqlite.execAsync('PRAGMA journal_mode = WAL');
    const db = createExpoDb(sqlite);
    await migrate(db);
    await seedExercises(db, seedJson as SeedExercise[]);
    return db;
  })();
  return opening;
}
