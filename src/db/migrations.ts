import type { Db } from './Db';

/**
 * Versioned schema migrations, tracked in PRAGMA user_version. Migration N (1-based) takes the
 * database from version N-1 to N. Never edit a migration that has shipped: add a new one.
 */
const MIGRATIONS: string[][] = [
  // 1: initial schema
  [
    `CREATE TABLE exercises (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      equipment TEXT,
      is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1)),
      ranked_key TEXT CHECK (ranked_key IN ('bench', 'squat', 'deadlift', 'ohp', 'row')),
      archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
    )`,
    `CREATE TABLE routines (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE routine_exercises (
      id TEXT PRIMARY KEY,
      routine_id TEXT NOT NULL REFERENCES routines (id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises (id),
      position INTEGER NOT NULL,
      target_sets INTEGER NOT NULL,
      target_reps INTEGER NOT NULL,
      rest_seconds INTEGER NOT NULL
    )`,
    `CREATE TABLE workouts (
      id TEXT PRIMARY KEY,
      routine_id TEXT REFERENCES routines (id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      notes TEXT
    )`,
    // At most one active workout: every active row has the same indexed value (1).
    `CREATE UNIQUE INDEX workouts_one_active ON workouts ((ended_at IS NULL)) WHERE ended_at IS NULL`,
    `CREATE TABLE workout_exercises (
      id TEXT PRIMARY KEY,
      workout_id TEXT NOT NULL REFERENCES workouts (id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises (id),
      position INTEGER NOT NULL,
      note TEXT
    )`,
    `CREATE TABLE sets (
      id TEXT PRIMARY KEY,
      workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises (id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      weight_kg REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL DEFAULT 0,
      is_warmup INTEGER NOT NULL DEFAULT 0 CHECK (is_warmup IN (0, 1)),
      completed_at TEXT
    )`,
    `CREATE TABLE bodyweight_log (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL UNIQUE,
      kg REAL NOT NULL
    )`,
    `CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
    'CREATE INDEX routine_exercises_routine ON routine_exercises (routine_id)',
    'CREATE INDEX workout_exercises_workout ON workout_exercises (workout_id)',
    'CREATE INDEX workout_exercises_exercise ON workout_exercises (exercise_id)',
    'CREATE INDEX sets_workout_exercise ON sets (workout_exercise_id)',
  ],
  // 2: the plans made by the Treinador
  [
    `CREATE TABLE coach_plans (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      inputs_json TEXT NOT NULL,
      plan_json TEXT NOT NULL,
      targets_json TEXT NOT NULL,
      engine_version INTEGER NOT NULL
    )`,
  ],
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Switches foreign keys on and brings the schema up to date. Safe to run on every app start. */
export async function migrate(db: Db): Promise<void> {
  // Per connection, and a no-op inside a transaction, so it goes first.
  await db.run('PRAGMA foreign_keys = ON');

  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  for (let version = current + 1; version <= MIGRATIONS.length; version++) {
    await db.transaction(async () => {
      for (const sql of MIGRATIONS[version - 1]) await db.run(sql);
      await db.run(`PRAGMA user_version = ${version}`);
    });
  }
}
