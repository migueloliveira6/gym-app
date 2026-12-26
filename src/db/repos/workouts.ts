import { findRecords } from '@/domain/records';
import type { RecordKind, SetInput } from '@/domain/types';
import { isValidSet, totalVolume } from '@/domain/volume';

import type { Db } from '../Db';
import { newId } from '../ids';
import { exerciseHistory } from './history';
import { getRoutine } from './routines';

export type ActiveSet = {
  id: string;
  position: number;
  weightKg: number;
  reps: number;
  isWarmup: boolean;
  completedAt: string | null;
};

export type ActiveExercise = {
  /** The workout_exercises row id (one block of an exercise inside this workout). */
  id: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  equipment: string | null;
  position: number;
  note: string | null;
  /** Rest from the routine the workout started from; null when it did not come from one. */
  restSeconds: number | null;
  /** Reps per set from the same routine, to suggest when there is no history; null as above. */
  targetReps: number | null;
  sets: ActiveSet[];
};

export type ActiveWorkout = {
  id: string;
  routineId: string | null;
  name: string;
  startedAt: string;
  notes: string | null;
  exercises: ActiveExercise[];
};

export type WorkoutRecord = {
  exerciseId: string;
  exerciseName: string;
  setId: string;
  kind: RecordKind;
  weightKg: number;
  reps: number;
};

export type WorkoutSummary = {
  workoutId: string;
  name: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  volumeKg: number;
  /** Completed working sets (warm-ups not counted). */
  setCount: number;
  exerciseCount: number;
  records: WorkoutRecord[];
};

export const EMPTY_WORKOUT_NAME = 'Treino livre';
export const MAX_WEIGHT_KG = 1000;
export const MAX_REPS = 100;

type SetRow = {
  id: string;
  workout_exercise_id: string;
  position: number;
  weight_kg: number;
  reps: number;
  is_warmup: number;
  completed_at: string | null;
};

const toSetInput = (r: Pick<SetRow, 'weight_kg' | 'reps' | 'is_warmup' | 'completed_at'>): SetInput => ({
  weightKg: r.weight_kg,
  reps: r.reps,
  isWarmup: r.is_warmup === 1,
  completedAt: r.completed_at,
});

function assertValidSetValues(weightKg: number, reps: number): void {
  const weightOk = Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= MAX_WEIGHT_KG;
  const repsOk = Number.isInteger(reps) && reps >= 0 && reps <= MAX_REPS;
  if (!weightOk || !repsOk) throw new Error('invalid_set');
}

async function insertSet(
  db: Db,
  workoutExerciseId: string,
  position: number,
  values: { weightKg: number; reps: number; isWarmup: boolean },
): Promise<string> {
  const id = newId();
  await db.run(
    'INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, is_warmup, completed_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
    [id, workoutExerciseId, position, values.weightKg, values.reps, values.isWarmup ? 1 : 0],
  );
  return id;
}

async function insertWorkoutExercise(db: Db, workoutId: string, exerciseId: string, position: number): Promise<string> {
  const id = newId();
  await db.run('INSERT INTO workout_exercises (id, workout_id, exercise_id, position) VALUES (?, ?, ?, ?)', [
    id,
    workoutId,
    exerciseId,
    position,
  ]);
  return id;
}

/**
 * Starts a workout, empty or from a routine. From a routine it copies the exercises in order,
 * each with targetSets empty sets. Only one workout can be active at a time.
 */
export async function startWorkout(db: Db, input: { routineId?: string; name?: string; now: string }): Promise<string> {
  if (await db.get('SELECT id FROM workouts WHERE ended_at IS NULL')) throw new Error('workout_already_active');

  const routine = input.routineId ? await getRoutine(db, input.routineId) : null;
  if (input.routineId && !routine) throw new Error('routine_not_found');
  const name = input.name?.trim() || routine?.name || EMPTY_WORKOUT_NAME;

  const id = newId();
  await db.transaction(async () => {
    await db.run('INSERT INTO workouts (id, routine_id, name, started_at) VALUES (?, ?, ?, ?)', [
      id,
      routine?.id ?? null,
      name,
      input.now,
    ]);
    for (const [position, item] of (routine?.items ?? []).entries()) {
      const weId = await insertWorkoutExercise(db, id, item.exerciseId, position);
      for (let s = 0; s < item.targetSets; s++) await insertSet(db, weId, s, { weightKg: 0, reps: 0, isWarmup: false });
    }
  });
  return id;
}

export async function getActiveWorkout(db: Db): Promise<ActiveWorkout | null> {
  const workout = await db.get<{ id: string; routine_id: string | null; name: string; started_at: string; notes: string | null }>(
    'SELECT id, routine_id, name, started_at, notes FROM workouts WHERE ended_at IS NULL',
  );
  if (!workout) return null;

  const exercises = await db.all<{
    id: string;
    exercise_id: string;
    position: number;
    note: string | null;
    name: string;
    muscle_group: string;
    equipment: string | null;
  }>(
    `SELECT we.id, we.exercise_id, we.position, we.note, e.name, e.muscle_group, e.equipment
     FROM workout_exercises we
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id = ?
     ORDER BY we.position`,
    [workout.id],
  );
  const sets = await db.all<SetRow>(
    `SELECT s.id, s.workout_exercise_id, s.position, s.weight_kg, s.reps, s.is_warmup, s.completed_at
     FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ?
     ORDER BY s.position`,
    [workout.id],
  );
  const routineItems = await db.all<{ exercise_id: string; target_reps: number; rest_seconds: number }>(
    'SELECT exercise_id, target_reps, rest_seconds FROM routine_exercises WHERE routine_id = ? ORDER BY position',
    [workout.routine_id],
  );
  /** The routine's line for a block. An exercise that is there twice is matched in order. */
  const planFor = (index: number) => {
    const exerciseId = exercises[index].exercise_id;
    const lines = routineItems.filter((r) => r.exercise_id === exerciseId);
    const before = exercises.slice(0, index).filter((e) => e.exercise_id === exerciseId).length;
    return lines[before] ?? lines[0];
  };

  return {
    id: workout.id,
    routineId: workout.routine_id,
    name: workout.name,
    startedAt: workout.started_at,
    notes: workout.notes,
    exercises: exercises.map((e, index) => ({
      id: e.id,
      exerciseId: e.exercise_id,
      exerciseName: e.name,
      muscleGroup: e.muscle_group,
      equipment: e.equipment,
      position: e.position,
      note: e.note,
      restSeconds: planFor(index)?.rest_seconds ?? null,
      targetReps: planFor(index)?.target_reps ?? null,
      sets: sets
        .filter((s) => s.workout_exercise_id === e.id)
        .map((s) => ({ id: s.id, position: s.position, ...toSetInput(s) })),
    })),
  };
}

/** Adds an exercise at the end of the workout and returns its workout_exercises id. */
export async function addExercise(db: Db, workoutId: string, exerciseId: string): Promise<string> {
  const last = await db.get<{ position: number }>(
    'SELECT MAX(position) AS position FROM workout_exercises WHERE workout_id = ?',
    [workoutId],
  );
  return insertWorkoutExercise(db, workoutId, exerciseId, (last?.position ?? -1) + 1);
}

/**
 * Adds a set to one exercise block. Values missing from init are copied from the block's last set,
 * or, for its first set, from the first valid set of the last finished session; otherwise 0 and 0.
 */
export async function addSet(
  db: Db,
  workoutExerciseId: string,
  init: { weightKg?: number; reps?: number; isWarmup?: boolean } = {},
): Promise<string> {
  const block = await db.get<{ exercise_id: string; started_at: string }>(
    `SELECT we.exercise_id, w.started_at FROM workout_exercises we JOIN workouts w ON w.id = we.workout_id WHERE we.id = ?`,
    [workoutExerciseId],
  );
  if (!block) throw new Error('not_found');

  const last = await db.get<{ position: number; weight_kg: number; reps: number }>(
    'SELECT position, weight_kg, reps FROM sets WHERE workout_exercise_id = ? ORDER BY position DESC LIMIT 1',
    [workoutExerciseId],
  );
  let copied = { weightKg: 0, reps: 0 };
  if (last) copied = { weightKg: last.weight_kg, reps: last.reps };
  else copied = (await lastPerformance(db, block.exercise_id, block.started_at))[0] ?? copied;

  const values = {
    weightKg: init.weightKg ?? copied.weightKg,
    reps: init.reps ?? copied.reps,
    isWarmup: init.isWarmup ?? false,
  };
  assertValidSetValues(values.weightKg, values.reps);
  return insertSet(db, workoutExerciseId, (last?.position ?? -1) + 1, values);
}

/** Weight 0–1000 kg and whole reps 0–100, else Error('invalid_set'). */
export async function updateSet(
  db: Db,
  setId: string,
  patch: { weightKg?: number; reps?: number; isWarmup?: boolean },
): Promise<void> {
  const current = await db.get<SetRow>('SELECT weight_kg, reps, is_warmup FROM sets WHERE id = ?', [setId]);
  if (!current) throw new Error('not_found');
  const weightKg = patch.weightKg ?? current.weight_kg;
  const reps = patch.reps ?? current.reps;
  const isWarmup = patch.isWarmup ?? current.is_warmup === 1;
  assertValidSetValues(weightKg, reps);
  await db.run('UPDATE sets SET weight_kg = ?, reps = ?, is_warmup = ? WHERE id = ?', [weightKg, reps, isWarmup ? 1 : 0, setId]);
}

/** Marks a set done. A set with no reps cannot be done (Error('invalid_set')). */
export async function completeSet(db: Db, setId: string, nowIso: string): Promise<void> {
  const set = await db.get<{ reps: number }>('SELECT reps FROM sets WHERE id = ?', [setId]);
  if (!set) throw new Error('not_found');
  if (set.reps < 1) throw new Error('invalid_set');
  await db.run('UPDATE sets SET completed_at = ? WHERE id = ?', [nowIso, setId]);
}

export async function uncompleteSet(db: Db, setId: string): Promise<void> {
  await db.run('UPDATE sets SET completed_at = NULL WHERE id = ?', [setId]);
}

export async function removeSet(db: Db, setId: string): Promise<void> {
  await db.run('DELETE FROM sets WHERE id = ?', [setId]);
}

export async function removeExercise(db: Db, workoutExerciseId: string): Promise<void> {
  await db.run('DELETE FROM workout_exercises WHERE id = ?', [workoutExerciseId]);
}

export async function updateExerciseNote(db: Db, workoutExerciseId: string, note: string): Promise<void> {
  await db.run('UPDATE workout_exercises SET note = ? WHERE id = ?', [note.trim() || null, workoutExerciseId]);
}

/** orderedIds must be exactly the workout's exercise block ids, else Error('invalid_order'). */
export async function reorderExercises(db: Db, workoutId: string, orderedIds: string[]): Promise<void> {
  const rows = await db.all<{ id: string }>('SELECT id FROM workout_exercises WHERE workout_id = ?', [workoutId]);
  const current = new Set(rows.map((r) => r.id));
  if (orderedIds.length !== current.size || new Set(orderedIds).size !== current.size || !orderedIds.every((id) => current.has(id))) {
    throw new Error('invalid_order');
  }
  await db.transaction(async () => {
    for (const [position, id] of orderedIds.entries()) {
      await db.run('UPDATE workout_exercises SET position = ? WHERE id = ?', [position, id]);
    }
  });
}

/**
 * Ends the workout: drops sets never completed (and exercises left with none) and stores ended_at.
 * If nothing was completed, the workout is deleted and null is returned.
 */
export async function finishWorkout(db: Db, workoutId: string, nowIso: string): Promise<WorkoutSummary | null> {
  const ended = await db.transaction(async () => {
    await db.run(
      `DELETE FROM sets WHERE completed_at IS NULL
         AND workout_exercise_id IN (SELECT id FROM workout_exercises WHERE workout_id = ?)`,
      [workoutId],
    );
    await db.run(
      `DELETE FROM workout_exercises WHERE workout_id = ?
         AND NOT EXISTS (SELECT 1 FROM sets s WHERE s.workout_exercise_id = workout_exercises.id)`,
      [workoutId],
    );
    const remaining = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workout_exercises WHERE workout_id = ?', [workoutId]);
    if (!remaining?.n) {
      await db.run('DELETE FROM workouts WHERE id = ?', [workoutId]);
      return false;
    }
    await db.run('UPDATE workouts SET ended_at = ? WHERE id = ?', [nowIso, workoutId]);
    return true;
  });
  return ended ? summarizeWorkout(db, workoutId) : null;
}

async function summarizeWorkout(db: Db, workoutId: string): Promise<WorkoutSummary> {
  const workout = await db.get<{ name: string; started_at: string; ended_at: string }>(
    'SELECT name, started_at, ended_at FROM workouts WHERE id = ?',
    [workoutId],
  );
  if (!workout) throw new Error('not_found');

  const rows = await db.all<SetRow & { exercise_id: string; exercise_name: string }>(
    `SELECT s.id, s.workout_exercise_id, s.position, s.weight_kg, s.reps, s.is_warmup, s.completed_at,
            we.exercise_id, e.name AS exercise_name
     FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id = ?
     ORDER BY we.position, s.position`,
    [workoutId],
  );
  const sets = rows.map(toSetInput);
  const byId = new Map(rows.map((r) => [r.id, r]));

  const records: WorkoutRecord[] = [];
  for (const exerciseId of new Set(rows.map((r) => r.exercise_id))) {
    for (const record of findRecords(await exerciseHistory(db, exerciseId))) {
      const row = byId.get(record.setId);
      if (!row) continue; // a PR from an earlier workout
      records.push({
        exerciseId,
        exerciseName: row.exercise_name,
        setId: record.setId,
        kind: record.kind,
        weightKg: row.weight_kg,
        reps: row.reps,
      });
    }
  }

  return {
    workoutId,
    name: workout.name,
    startedAt: workout.started_at,
    endedAt: workout.ended_at,
    durationSeconds: Math.round((Date.parse(workout.ended_at) - Date.parse(workout.started_at)) / 1000),
    volumeKg: totalVolume(sets),
    setCount: sets.filter((s) => s.completedAt !== null && !s.isWarmup).length,
    exerciseCount: new Set(rows.map((r) => r.workout_exercise_id)).size,
    records,
  };
}

export async function discardWorkout(db: Db, workoutId: string): Promise<void> {
  await db.run('DELETE FROM workouts WHERE id = ?', [workoutId]);
}

/**
 * The valid sets of the exercise in the most recent finished workout that started before
 * beforeIso and included it, in position order. Used for the "Anterior" column.
 */
export async function lastPerformance(db: Db, exerciseId: string, beforeIso: string): Promise<{ weightKg: number; reps: number }[]> {
  const session = await db.get<{ id: string }>(
    `SELECT w.id FROM workouts w
     WHERE w.ended_at IS NOT NULL AND w.started_at < ?
       AND EXISTS (SELECT 1 FROM workout_exercises we WHERE we.workout_id = w.id AND we.exercise_id = ?)
     ORDER BY w.started_at DESC LIMIT 1`,
    [beforeIso, exerciseId],
  );
  if (!session) return [];
  const rows = await db.all<SetRow>(
    `SELECT s.weight_kg, s.reps, s.is_warmup, s.completed_at
     FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? AND we.exercise_id = ?
     ORDER BY we.position, s.position`,
    [session.id, exerciseId],
  );
  return rows
    .map(toSetInput)
    .filter(isValidSet)
    .map((s) => ({ weightKg: s.weightKg, reps: s.reps }));
}
