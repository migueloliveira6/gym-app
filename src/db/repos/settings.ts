import type { Db } from '../Db';

/** Key-value settings: `sex` (male/female), `rest_default_seconds`, `rest_ends_at`. */

export async function getSetting(db: Db, key: string): Promise<string | null> {
  const row = await db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setSetting(db: Db, key: string, value: string): Promise<void> {
  await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

export async function deleteSetting(db: Db, key: string): Promise<void> {
  await db.run('DELETE FROM settings WHERE key = ?', [key]);
}
