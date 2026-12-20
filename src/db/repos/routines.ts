import type { Db } from '../Db';
import { newId } from '../ids';

export type RoutineItemInput = { exerciseId: string; targetSets: number; targetReps: number; restSeconds: number };

export type RoutineItem = RoutineItemInput & { id: string; position: number; exerciseName: string };

export type Routine = { id: string; name: string; notes: string | null; createdAt: string; items: RoutineItem[] };

export type RoutineSummary = { id: string; name: string; exerciseNames: string[] };

const LIMITS = {
  targetSets: [1, 20, 'invalid_target_sets'],
  targetReps: [1, 100, 'invalid_target_reps'],
  restSeconds: [0, 3600, 'invalid_rest_seconds'],
} as const;

function validate(input: { name: string; items: RoutineItemInput[] }): string {
  const name = input.name.trim();
  if (name === '') throw new Error('invalid_name');
  for (const item of input.items) {
    for (const [field, [min, max, error]] of Object.entries(LIMITS)) {
      const value = item[field as keyof typeof LIMITS];
      if (!Number.isInteger(value) || value < min || value > max) throw new Error(error);
    }
  }
  return name;
}

async function insertItems(db: Db, routineId: string, items: RoutineItemInput[]): Promise<void> {
  for (const [position, item] of items.entries()) {
    await db.run(
      `INSERT INTO routine_exercises (id, routine_id, exercise_id, position, target_sets, target_reps, rest_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId(), routineId, item.exerciseId, position, item.targetSets, item.targetReps, item.restSeconds],
    );
  }
}

export async function createRoutine(db: Db, input: { name: string; items: RoutineItemInput[] }): Promise<string> {
  const name = validate(input);
  const id = newId();
  await db.transaction(async () => {
    await db.run('INSERT INTO routines (id, name, created_at) VALUES (?, ?, ?)', [id, name, new Date().toISOString()]);
    await insertItems(db, id, input.items);
  });
  return id;
}

/** Replaces the name and all items. Workouts already done from this routine are not touched. */
export async function updateRoutine(db: Db, id: string, input: { name: string; items: RoutineItemInput[] }): Promise<void> {
  const name = validate(input);
  await db.transaction(async () => {
    await db.run('UPDATE routines SET name = ? WHERE id = ?', [name, id]);
    await db.run('DELETE FROM routine_exercises WHERE routine_id = ?', [id]);
    await insertItems(db, id, input.items);
  });
}

type ItemRow = {
  id: string;
  routine_id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  exercise_name: string;
};

const ITEM_SELECT = `
  SELECT re.id, re.routine_id, re.exercise_id, re.position, re.target_sets, re.target_reps, re.rest_seconds,
         e.name AS exercise_name
  FROM routine_exercises re JOIN exercises e ON e.id = re.exercise_id`;

export async function getRoutine(db: Db, id: string): Promise<Routine | null> {
  const routine = await db.get<{ id: string; name: string; notes: string | null; created_at: string }>(
    'SELECT id, name, notes, created_at FROM routines WHERE id = ?',
    [id],
  );
  if (!routine) return null;
  const rows = await db.all<ItemRow>(`${ITEM_SELECT} WHERE re.routine_id = ? ORDER BY re.position`, [id]);
  return {
    id: routine.id,
    name: routine.name,
    notes: routine.notes,
    createdAt: routine.created_at,
    items: rows.map((r) => ({
      id: r.id,
      position: r.position,
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      targetSets: r.target_sets,
      targetReps: r.target_reps,
      restSeconds: r.rest_seconds,
    })),
  };
}

/** Routines by name, each with its exercise names in order (for the home screen). */
export async function listRoutines(db: Db): Promise<RoutineSummary[]> {
  const routines = await db.all<{ id: string; name: string }>('SELECT id, name FROM routines ORDER BY name COLLATE NOCASE');
  const rows = await db.all<ItemRow>(`${ITEM_SELECT} ORDER BY re.routine_id, re.position`);
  const names = new Map<string, string[]>();
  for (const r of rows) names.set(r.routine_id, [...(names.get(r.routine_id) ?? []), r.exercise_name]);
  return routines.map((r) => ({ id: r.id, name: r.name, exerciseNames: names.get(r.id) ?? [] }));
}

/** Deletes the routine and its items; past workouts stay, with routine_id set to NULL. */
export async function deleteRoutine(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM routines WHERE id = ?', [id]);
}
