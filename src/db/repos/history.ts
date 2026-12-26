import { toLisbonDate } from '@/domain/dates';
import { estimateE1rm } from '@/domain/e1rm';
import type { PerformedSet } from '@/domain/types';
import { isValidSet, totalVolume } from '@/domain/volume';

import type { Db } from '../Db';
import { listExercises, type Exercise } from './exercises';

/**
 * Finished workouts and the history of each exercise. PRs and ranks are never stored: they are
 * computed from these sets, so editing or deleting a workout here corrects them by itself.
 */

export type WorkoutListItem = {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  volumeKg: number;
  /** Completed working sets (warm-ups left out). */
  setCount: number;
  exerciseNames: string[];
};

export type HistorySet = {
  id: string;
  position: number;
  weightKg: number;
  reps: number;
  isWarmup: boolean;
  completedAt: string | null;
};

export type HistoryExercise = {
  /** The workout_exercises id (one block of the workout). */
  id: string;
  exerciseId: string;
  exerciseName: string;
  equipment: string | null;
  position: number;
  note: string | null;
  sets: HistorySet[];
};

export type WorkoutDetail = Omit<WorkoutListItem, 'exerciseNames'> & {
  routineId: string | null;
  notes: string | null;
  exercises: HistoryExercise[];
};

export type ExerciseSession = {
  workoutId: string;
  workoutName: string;
  startedAt: string;
  sets: { setId: string; weightKg: number; reps: number; isWarmup: boolean }[];
};

type WorkoutRow = {
  id: string;
  name: string;
  routine_id: string | null;
  started_at: string;
  ended_at: string;
  notes: string | null;
};

type SetRow = {
  id: string;
  workout_exercise_id: string;
  position: number;
  weight_kg: number;
  reps: number;
  is_warmup: number;
  completed_at: string | null;
};

const toHistorySet = (r: SetRow): HistorySet => ({
  id: r.id,
  position: r.position,
  weightKg: r.weight_kg,
  reps: r.reps,
  isWarmup: r.is_warmup === 1,
  completedAt: r.completed_at,
});

const toPerformed = (s: HistorySet): PerformedSet => ({
  setId: s.id,
  weightKg: s.weightKg,
  reps: s.reps,
  isWarmup: s.isWarmup,
  completedAt: s.completedAt,
});

function stats(w: WorkoutRow, sets: HistorySet[]) {
  return {
    id: w.id,
    name: w.name,
    startedAt: w.started_at,
    endedAt: w.ended_at,
    durationSeconds: Math.round((Date.parse(w.ended_at) - Date.parse(w.started_at)) / 1000),
    volumeKg: totalVolume(sets),
    setCount: sets.filter((s) => s.completedAt !== null && !s.isWarmup).length,
  };
}

const placeholders = (n: number) => Array(n).fill('?').join(', ');

/** Finished workouts, newest first. Page with `beforeIso` = the last item's startedAt. */
export async function listWorkouts(db: Db, opts: { limit?: number; beforeIso?: string } = {}): Promise<WorkoutListItem[]> {
  const params: unknown[] = [];
  let where = 'ended_at IS NOT NULL';
  if (opts.beforeIso) {
    where += ' AND started_at < ?';
    params.push(opts.beforeIso);
  }
  params.push(opts.limit ?? 50);
  const workouts = await db.all<WorkoutRow>(
    `SELECT id, name, routine_id, started_at, ended_at, notes FROM workouts WHERE ${where} ORDER BY started_at DESC LIMIT ?`,
    params,
  );
  if (!workouts.length) return [];

  const ids = workouts.map((w) => w.id);
  const sets = await db.all<SetRow & { workout_id: string }>(
    `SELECT s.*, we.workout_id FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id IN (${placeholders(ids.length)})`,
    ids,
  );
  const blocks = await db.all<{ workout_id: string; name: string }>(
    `SELECT we.workout_id, e.name FROM workout_exercises we JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id IN (${placeholders(ids.length)}) ORDER BY we.position`,
    ids,
  );

  return workouts.map((w) => ({
    ...stats(w, sets.filter((s) => s.workout_id === w.id).map(toHistorySet)),
    exerciseNames: [...new Set(blocks.filter((b) => b.workout_id === w.id).map((b) => b.name))],
  }));
}

/** A finished (or active) workout with every block and set in order; null if unknown. */
export async function getWorkoutDetail(db: Db, id: string): Promise<WorkoutDetail | null> {
  const w = await db.get<WorkoutRow>('SELECT id, name, routine_id, started_at, ended_at, notes FROM workouts WHERE id = ?', [id]);
  if (!w) return null;

  const blocks = await db.all<{ id: string; exercise_id: string; name: string; equipment: string | null; position: number; note: string | null }>(
    `SELECT we.id, we.exercise_id, e.name, e.equipment, we.position, we.note
     FROM workout_exercises we JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id = ? ORDER BY we.position`,
    [id],
  );
  const sets = await db.all<SetRow>(
    `SELECT s.* FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? ORDER BY s.position`,
    [id],
  );

  const exercises = blocks.map((b) => ({
    id: b.id,
    exerciseId: b.exercise_id,
    exerciseName: b.name,
    equipment: b.equipment,
    position: b.position,
    note: b.note,
    sets: sets.filter((s) => s.workout_exercise_id === b.id).map(toHistorySet),
  }));
  return {
    ...stats(w, exercises.flatMap((e) => e.sets)),
    routineId: w.routine_id,
    notes: w.notes,
    exercises,
  };
}

/** Deletes a workout with all its exercises and sets (the caller confirms first). */
export async function deleteWorkout(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM workouts WHERE id = ?', [id]);
}

/** Removes one set from a past workout, and its exercise block if that leaves it empty. */
export async function removeHistorySet(db: Db, setId: string): Promise<void> {
  await db.transaction(async () => {
    const set = await db.get<{ workout_exercise_id: string }>('SELECT workout_exercise_id FROM sets WHERE id = ?', [setId]);
    if (!set) return;
    await db.run('DELETE FROM sets WHERE id = ?', [setId]);
    await db.run(
      `DELETE FROM workout_exercises WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM sets WHERE workout_exercise_id = ?)`,
      [set.workout_exercise_id, set.workout_exercise_id],
    );
  });
}

type ExerciseSetRow = SetRow & { workout_id: string; workout_name: string; started_at: string };

/** Every set of the exercise in finished workouts, with its workout. Each set appears once. */
async function exerciseSetRows(db: Db, exerciseId: string): Promise<ExerciseSetRow[]> {
  return db.all<ExerciseSetRow>(
    `SELECT s.*, w.id AS workout_id, w.name AS workout_name, w.started_at
     FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND w.ended_at IS NOT NULL
     ORDER BY w.started_at, we.position, s.position`,
    [exerciseId],
  );
}

export type ExerciseSets = { exercise: Exercise; sets: PerformedSet[] };

/** Every exercise of the finished workouts with its sets, archived ones included. Optionally leaves one workout out. */
export async function setsByExercise(db: Db, opts: { excludeWorkoutId?: string } = {}): Promise<ExerciseSets[]> {
  const [exercises, rows] = await Promise.all([
    listExercises(db, { includeArchived: true }),
    db.all<SetRow & { exercise_id: string }>(
      `SELECT s.*, we.exercise_id
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       WHERE w.ended_at IS NOT NULL AND w.id <> ?`,
      [opts.excludeWorkoutId ?? ''],
    ),
  ]);
  const byId = new Map<string, PerformedSet[]>();
  for (const r of rows) {
    if (!byId.has(r.exercise_id)) byId.set(r.exercise_id, []);
    byId.get(r.exercise_id)!.push(toPerformed(toHistorySet(r)));
  }
  return exercises.filter((e) => byId.has(e.id)).map((exercise) => ({ exercise, sets: byId.get(exercise.id)! }));
}

/** The exercise's sets in finished workouts, in the order they were done (input to findRecords). */
export async function exerciseHistory(db: Db, exerciseId: string): Promise<PerformedSet[]> {
  return (await exerciseSetRows(db, exerciseId)).map((r) => toPerformed(toHistorySet(r)));
}

/** Best e1RM of each session (valid sets of up to 12 reps), oldest first, dated in Lisbon. */
export async function bestE1rmBySession(db: Db, exerciseId: string): Promise<{ date: string; e1rm: number }[]> {
  const best = new Map<string, { startedAt: string; e1rm: number }>();
  for (const r of await exerciseSetRows(db, exerciseId)) {
    const set = toPerformed(toHistorySet(r));
    const e1rm = isValidSet(set) ? estimateE1rm(set.weightKg, set.reps) : null;
    if (e1rm === null) continue;
    const current = best.get(r.workout_id);
    if (!current || e1rm > current.e1rm) best.set(r.workout_id, { startedAt: r.started_at, e1rm });
  }
  return [...best.values()]
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    .map((p) => ({ date: toLisbonDate(p.startedAt), e1rm: p.e1rm }));
}

/** The exercise's past sessions, newest first, with their sets (warm-ups included). */
export async function exerciseSessions(db: Db, exerciseId: string): Promise<ExerciseSession[]> {
  const sessions = new Map<string, ExerciseSession>();
  for (const r of await exerciseSetRows(db, exerciseId)) {
    let session = sessions.get(r.workout_id);
    if (!session) {
      session = { workoutId: r.workout_id, workoutName: r.workout_name, startedAt: r.started_at, sets: [] };
      sessions.set(r.workout_id, session);
    }
    session.sets.push({ setId: r.id, weightKg: r.weight_kg, reps: r.reps, isWarmup: r.is_warmup === 1 });
  }
  return [...sessions.values()].reverse();
}

/** The Lisbon day of each finished workout from `sinceDate` (YYYY-MM-DD) on, oldest first. */
export async function trainingDays(db: Db, sinceDate: string): Promise<string[]> {
  // Lisbon is never behind UTC, so nothing from that day on started before the UTC day before it.
  const from = new Date(Date.parse(`${sinceDate}T00:00:00Z`) - 86_400_000).toISOString();
  const rows = await db.all<{ started_at: string }>(
    'SELECT started_at FROM workouts WHERE ended_at IS NOT NULL AND started_at >= ? ORDER BY started_at',
    [from],
  );
  return rows.map((r) => toLisbonDate(r.started_at)).filter((day) => day >= sinceDate);
}

/** When each routine was last done (start of its last finished workout), by routine id. */
export async function lastDoneByRoutine(db: Db): Promise<Record<string, string>> {
  const rows = await db.all<{ routine_id: string; last: string }>(
    `SELECT routine_id, MAX(started_at) AS last FROM workouts
     WHERE ended_at IS NOT NULL AND routine_id IS NOT NULL GROUP BY routine_id`,
  );
  return Object.fromEntries(rows.map((r) => [r.routine_id, r.last]));
}

export type MonthTotal = { /** YYYY-MM, in Lisbon. */ month: string; workouts: number; volumeKg: number };

/** Finished workouts and volume of each month that has any, newest first. */
export async function monthTotals(db: Db): Promise<MonthTotal[]> {
  const workouts = await db.all<{ id: string; started_at: string }>(
    'SELECT id, started_at FROM workouts WHERE ended_at IS NOT NULL ORDER BY started_at DESC',
  );
  const sets = new Map<string, HistorySet[]>();
  const rows = await db.all<SetRow & { workout_id: string }>(
    `SELECT s.*, we.workout_id FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE w.ended_at IS NOT NULL`,
  );
  for (const r of rows) sets.set(r.workout_id, [...(sets.get(r.workout_id) ?? []), toHistorySet(r)]);

  const months = new Map<string, MonthTotal>();
  for (const w of workouts) {
    const month = toLisbonDate(w.started_at).slice(0, 7);
    const total = months.get(month) ?? { month, workouts: 0, volumeKg: 0 };
    months.set(month, {
      month,
      workouts: total.workouts + 1,
      volumeKg: total.volumeKg + totalVolume(sets.get(w.id) ?? []),
    });
  }
  return [...months.values()];
}

export type LastDone = { /** Start of the workout. */ startedAt: string; weightKg: number; reps: number };

/** The heaviest set of the last finished workout with each exercise, by exercise id. Bodyweight sets count, warm-ups do not. */
export async function lastDoneByExercise(db: Db): Promise<Record<string, LastDone>> {
  const rows = await db.all<{ exercise_id: string; started_at: string; weight_kg: number; reps: number }>(
    `SELECT we.exercise_id, w.started_at, s.weight_kg, s.reps FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE w.ended_at IS NOT NULL AND s.completed_at IS NOT NULL AND s.is_warmup = 0
     ORDER BY w.started_at DESC, s.weight_kg DESC, s.reps DESC`,
  );
  const last: Record<string, LastDone> = {};
  for (const r of rows) last[r.exercise_id] ??= { startedAt: r.started_at, weightKg: r.weight_kg, reps: r.reps };
  return last;
}

/** The best e1RM of each exercise that has one, from the valid sets of finished workouts. */
export async function bestE1rmByExercise(db: Db): Promise<Record<string, number>> {
  const rows = await db.all<SetRow & { exercise_id: string }>(
    `SELECT s.*, we.exercise_id FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE w.ended_at IS NOT NULL`,
  );
  const best: Record<string, number> = {};
  for (const r of rows) {
    const set = toPerformed(toHistorySet(r));
    const e1rm = isValidSet(set) ? estimateE1rm(set.weightKg, set.reps) : null;
    if (e1rm !== null && e1rm > (best[r.exercise_id] ?? 0)) best[r.exercise_id] = e1rm;
  }
  return best;
}
