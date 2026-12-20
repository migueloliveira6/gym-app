import type { RankedKey } from '@/domain/standards';
import { foldText } from '@/domain/text';

import type { Db } from '../Db';
import { newId } from '../ids';

export type Exercise = {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string | null;
  isCustom: boolean;
  rankedKey: RankedKey | null;
  archived: boolean;
};

/** One entry of assets/exercises.json (copied from yuhonas/free-exercise-db). */
export type SeedExercise = { id: string; name: string; muscleGroup: string; equipment: string | null };

/** The exercise from the bundled database that each ranked lift starts linked to. */
export const RANKED_SEED_IDS: Record<RankedKey, string> = {
  bench: 'Barbell_Bench_Press_-_Medium_Grip',
  squat: 'Barbell_Squat',
  deadlift: 'Barbell_Deadlift',
  ohp: 'Standing_Military_Press',
  row: 'Bent_Over_Barbell_Row',
};

type ExerciseRow = {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string | null;
  is_custom: number;
  ranked_key: RankedKey | null;
  archived: number;
};

const COLUMNS = 'id, name, muscle_group, equipment, is_custom, ranked_key, archived';

function toExercise(r: ExerciseRow): Exercise {
  return {
    id: r.id,
    name: r.name,
    muscleGroup: r.muscle_group,
    equipment: r.equipment,
    isCustom: r.is_custom === 1,
    rankedKey: r.ranked_key,
    archived: r.archived === 1,
  };
}

/**
 * Inserts the bundled exercises that are not in the database yet. Rows already there are left
 * alone, so changes the user made (archiving, ranked links) survive. Cheap to call on every start.
 */
export async function seedExercises(db: Db, source: SeedExercise[]): Promise<void> {
  const seeded = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE is_custom = 0');
  if ((seeded?.n ?? 0) >= source.length) return;

  const rankedKeyById = new Map(Object.entries(RANKED_SEED_IDS).map(([key, id]) => [id, key]));
  await db.transaction(async () => {
    for (const e of source) {
      await db.run(
        `INSERT OR IGNORE INTO exercises (${COLUMNS}) VALUES (?, ?, ?, ?, 0, ?, 0)`,
        [e.id, e.name, e.muscleGroup, e.equipment, rankedKeyById.get(e.id) ?? null],
      );
    }
  });
}

export async function createExercise(
  db: Db,
  input: { name: string; muscleGroup: string; equipment?: string; rankedKey?: RankedKey },
): Promise<Exercise> {
  const name = input.name.trim();
  if (name === '') throw new Error('invalid_name');

  const active = await db.all<{ name: string }>('SELECT name FROM exercises WHERE archived = 0');
  const wanted = name.toLowerCase();
  if (active.some((e) => e.name.toLowerCase() === wanted)) throw new Error('exercise_name_taken');

  const exercise: Exercise = {
    id: newId(),
    name,
    muscleGroup: input.muscleGroup,
    equipment: input.equipment ?? null,
    isCustom: true,
    rankedKey: input.rankedKey ?? null,
    archived: false,
  };
  await db.run(`INSERT INTO exercises (${COLUMNS}) VALUES (?, ?, ?, ?, 1, ?, 0)`, [
    exercise.id,
    exercise.name,
    exercise.muscleGroup,
    exercise.equipment,
    exercise.rankedKey,
  ]);
  return exercise;
}

/** Exercises by name. The search ignores case and accents; filters match exactly. */
export async function listExercises(
  db: Db,
  filter: { query?: string; muscleGroup?: string; equipment?: string; includeArchived?: boolean } = {},
): Promise<Exercise[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (!filter.includeArchived) where.push('archived = 0');
  if (filter.muscleGroup) {
    where.push('muscle_group = ?');
    params.push(filter.muscleGroup);
  }
  if (filter.equipment) {
    where.push('equipment = ?');
    params.push(filter.equipment);
  }

  const rows = await db.all<ExerciseRow>(
    `SELECT ${COLUMNS} FROM exercises ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY name COLLATE NOCASE`,
    params,
  );

  const query = foldText(filter.query?.trim() ?? '');
  const matching = query ? rows.filter((r) => foldText(r.name).includes(query)) : rows;
  return matching.map(toExercise);
}

/** One exercise by id, archived or not; null if there is none. */
export async function getExercise(db: Db, id: string): Promise<Exercise | null> {
  const row = await db.get<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ?`, [id]);
  return row ? toExercise(row) : null;
}

/** "Deleting" an exercise archives it, so workouts that used it keep its name. */
export async function archiveExercise(db: Db, id: string): Promise<void> {
  await db.run('UPDATE exercises SET archived = 1 WHERE id = ?', [id]);
}

export async function setRankedKey(db: Db, id: string, key: RankedKey | null): Promise<void> {
  await db.run('UPDATE exercises SET ranked_key = ? WHERE id = ?', [key, id]);
}
