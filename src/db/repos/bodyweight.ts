import type { Db } from '../Db';
import { newId } from '../ids';

export const MIN_BODYWEIGHT_KG = 20;
export const MAX_BODYWEIGHT_KG = 400;

/** Logs the bodyweight for a day (YYYY-MM-DD). A second entry on the same day replaces the first. */
export async function setBodyweight(db: Db, date: string, kg: number): Promise<void> {
  if (!(kg >= MIN_BODYWEIGHT_KG && kg <= MAX_BODYWEIGHT_KG)) {
    throw new RangeError(`bodyweight must be ${MIN_BODYWEIGHT_KG}–${MAX_BODYWEIGHT_KG} kg, got ${kg}`);
  }
  await db.run('INSERT INTO bodyweight_log (id, date, kg) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET kg = excluded.kg', [
    newId(),
    date,
    kg,
  ]);
}

/** The most recent entry's kg, or null if none was logged yet. */
export async function latestBodyweight(db: Db): Promise<number | null> {
  const row = await db.get<{ kg: number }>('SELECT kg FROM bodyweight_log ORDER BY date DESC LIMIT 1');
  return row?.kg ?? null;
}

/** Entries, most recent first. */
export async function listBodyweight(db: Db, limit = 20): Promise<{ date: string; kg: number }[]> {
  return db.all<{ date: string; kg: number }>('SELECT date, kg FROM bodyweight_log ORDER BY date DESC LIMIT ?', [limit]);
}
