import type { Db } from '@/db/Db';
import { MAX_BODYWEIGHT_KG, MIN_BODYWEIGHT_KG } from '@/db/repos/bodyweight';
import { MAX_REPS, MAX_WEIGHT_KG } from '@/db/repos/workouts';
import { toLisbonDate } from '@/domain/dates';

/**
 * JSON backup of every table, and a CSV of the sets for spreadsheets. Importing replaces
 * everything, in one transaction: a bad file changes nothing.
 */

export type BackupV1 = { version: 1; exportedAt: string; tables: Record<string, unknown[]> };

/** text / int / real, with "?" when NULL is allowed. */
type ColumnType = 'text' | 'text?' | 'int' | 'real';

/** Every table, parents before children (the order to insert in), with its columns. */
const SCHEMA: [table: string, columns: Record<string, ColumnType>][] = [
  ['exercises', { id: 'text', name: 'text', muscle_group: 'text', equipment: 'text?', is_custom: 'int', ranked_key: 'text?', archived: 'int' }],
  ['routines', { id: 'text', name: 'text', notes: 'text?', created_at: 'text' }],
  ['routine_exercises', { id: 'text', routine_id: 'text', exercise_id: 'text', position: 'int', target_sets: 'int', target_reps: 'int', rest_seconds: 'int' }],
  ['workouts', { id: 'text', routine_id: 'text?', name: 'text', started_at: 'text', ended_at: 'text?', notes: 'text?' }],
  ['workout_exercises', { id: 'text', workout_id: 'text', exercise_id: 'text', position: 'int', note: 'text?' }],
  ['sets', { id: 'text', workout_exercise_id: 'text', position: 'int', weight_kg: 'real', reps: 'int', is_warmup: 'int', completed_at: 'text?' }],
  ['bodyweight_log', { id: 'text', date: 'text', kg: 'real' }],
  ['settings', { key: 'text', value: 'text' }],
  ['coach_plans', { id: 'text', created_at: 'text', inputs_json: 'text', plan_json: 'text', targets_json: 'text', engine_version: 'int' }],
];

/** Tables that copies made by older versions of the app do not have: they import as empty. */
const ADDED_LATER = ['coach_plans'];

/** Settings that describe this moment, not the person's data. */
const TRANSIENT_SETTINGS = ['rest_ends_at'];

const invalid = () => new Error('invalid_backup');

export async function exportBackup(db: Db): Promise<BackupV1> {
  const tables: Record<string, unknown[]> = {};
  for (const [table, columns] of SCHEMA) {
    const rows = await db.all<Record<string, unknown>>(`SELECT ${Object.keys(columns).join(', ')} FROM ${table} ORDER BY rowid`);
    tables[table] = table === 'settings' ? rows.filter((r) => !TRANSIENT_SETTINGS.includes(r.key as string)) : rows;
  }
  return { version: 1, exportedAt: new Date().toISOString(), tables };
}

/** Checks one value against its column type; returns it ready to insert, or throws. */
function checked(value: unknown, type: ColumnType): string | number | null {
  if (value === null || value === undefined) {
    if (type === 'text?') return null;
    throw invalid();
  }
  if (type === 'text' || type === 'text?') {
    if (typeof value !== 'string') throw invalid();
    return value;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || (type === 'int' && !Number.isInteger(value))) throw invalid();
  return value;
}

/** The limits the app enforces when typing, which the schema alone does not. */
function checkLimits(table: string, row: Record<string, string | number | null>) {
  const within = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max;
  if (table === 'sets' && !(within(row.weight_kg, 0, MAX_WEIGHT_KG) && within(row.reps, 0, MAX_REPS))) throw invalid();
  if (table === 'bodyweight_log' && !within(row.kg, MIN_BODYWEIGHT_KG, MAX_BODYWEIGHT_KG)) throw invalid();
  if (table === 'coach_plans') {
    try {
      for (const column of ['inputs_json', 'plan_json', 'targets_json']) JSON.parse(row[column] as string);
    } catch {
      throw invalid();
    }
  }
}

/** Validates the whole file before touching the database. */
function parse(data: unknown): [table: string, columns: string[], rows: (string | number | null)[][]][] {
  if (typeof data !== 'object' || data === null) throw invalid();
  const { version, tables } = data as { version?: unknown; tables?: unknown };
  if (version !== 1 || typeof tables !== 'object' || tables === null) throw invalid();

  return SCHEMA.map(([table, columnTypes]) => {
    const rows = (tables as Record<string, unknown>)[table] ?? (ADDED_LATER.includes(table) ? [] : undefined);
    if (!Array.isArray(rows)) throw invalid();
    const columns = Object.keys(columnTypes);
    const values = rows.map((raw) => {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw invalid();
      const row: Record<string, string | number | null> = {};
      for (const c of columns) row[c] = checked((raw as Record<string, unknown>)[c], columnTypes[c]);
      checkLimits(table, row);
      return columns.map((c) => row[c]);
    });
    return [table, columns, values];
  });
}

/**
 * Replaces all data with the backup's. Throws Error('invalid_backup') for anything that is not a
 * valid version 1 backup (wrong shape, wrong types, broken references); the database is unchanged.
 */
export async function importBackup(db: Db, data: unknown): Promise<void> {
  const tables = parse(data);
  try {
    await db.transaction(async () => {
      for (const [table] of [...SCHEMA].reverse()) await db.run(`DELETE FROM ${table}`);
      for (const [table, columns, rows] of tables) {
        const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
        for (const row of rows) await db.run(sql, row);
      }
    });
  } catch {
    throw invalid(); // a broken reference or a duplicate: the transaction was rolled back
  }
}

const CSV_HEADER = 'date,workout,exercise,set,weight_kg,reps,warmup';

/** Quotes a field that has a comma, quote or line break, doubling its quotes. */
function csvField(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Completed sets of finished workouts, oldest first; dates in Lisbon, decimals with a dot. */
export async function exportCsv(db: Db): Promise<string> {
  const rows = await db.all<{
    started_at: string;
    workout: string;
    exercise: string;
    block_id: string;
    weight_kg: number;
    reps: number;
    is_warmup: number;
  }>(
    `SELECT w.started_at, w.name AS workout, e.name AS exercise, we.id AS block_id, s.weight_kg, s.reps, s.is_warmup
     FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     JOIN exercises e ON e.id = we.exercise_id
     WHERE w.ended_at IS NOT NULL AND s.completed_at IS NOT NULL
     ORDER BY w.started_at, we.position, s.position`,
  );

  const setNumber = new Map<string, number>();
  const lines = rows.map((r) => {
    const n = (setNumber.get(r.block_id) ?? 0) + 1;
    setNumber.set(r.block_id, n);
    return [toLisbonDate(r.started_at), r.workout, r.exercise, n, r.weight_kg, r.reps, r.is_warmup].map(csvField).join(',');
  });
  return [CSV_HEADER, ...lines].join('\n') + '\n';
}
