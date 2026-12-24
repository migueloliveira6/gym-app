import type { Db } from '@/db/Db';
import { seedExercises, type SeedExercise } from '@/db/repos/exercises';
import { addExercise, addSet, completeSet, finishWorkout, getActiveWorkout, startWorkout, updateSet } from '@/db/repos/workouts';
import { toLisbonDate } from '@/domain/dates';

import { createMemoryDb } from './memoryDb';

/** A handful of real entries from assets/exercises.json, enough for most tests. */
export const SMALL_SEED: SeedExercise[] = [
  { id: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Barbell Bench Press - Medium Grip', muscleGroup: 'chest', equipment: 'barbell' },
  { id: 'Barbell_Squat', name: 'Barbell Squat', muscleGroup: 'quadriceps', equipment: 'barbell' },
  { id: 'Barbell_Deadlift', name: 'Barbell Deadlift', muscleGroup: 'glutes', equipment: 'barbell' },
  { id: 'Standing_Military_Press', name: 'Standing Military Press', muscleGroup: 'shoulders', equipment: 'barbell' },
  { id: 'Bent_Over_Barbell_Row', name: 'Bent Over Barbell Row', muscleGroup: 'middle back', equipment: 'barbell' },
  { id: 'Dumbbell_Flyes', name: 'Dumbbell Flyes', muscleGroup: 'chest', equipment: 'dumbbell' },
  { id: 'Pullups', name: 'Pullups', muscleGroup: 'lats', equipment: 'body only' },
];

export const BENCH = 'Barbell_Bench_Press_-_Medium_Grip';
export const SQUAT = 'Barbell_Squat';
export const FLYES = 'Dumbbell_Flyes';
export const PULLUPS = 'Pullups';

/** A migrated in-memory database with SMALL_SEED loaded. */
export async function createSeededDb(): Promise<Db> {
  const db = await createMemoryDb();
  await seedExercises(db, SMALL_SEED);
  return db;
}

type LoggedSet = [weightKg: number, reps: number, opts?: { warmup?: boolean }];

/** Logs and finishes a workout started at `startedAt` (ISO): one block per entry, sets 1 minute apart. */
export async function logWorkout(
  db: Db,
  startedAt: string,
  blocks: [exerciseId: string, sets: LoggedSet[]][],
  name?: string,
): Promise<string> {
  const id = await startWorkout(db, { name, now: startedAt });
  let minute = 0;
  for (const [exerciseId, sets] of blocks) {
    const weId = await addExercise(db, id, exerciseId);
    for (const [weightKg, reps, opts] of sets) {
      const setId = await addSet(db, weId, { weightKg, reps, isWarmup: opts?.warmup ?? false });
      await completeSet(db, setId, new Date(Date.parse(startedAt) + ++minute * 60_000).toISOString());
    }
  }
  await finishWorkout(db, id, new Date(Date.parse(startedAt) + 3_600_000).toISOString());
  return id;
}

/** Does and finishes a routine: every planned set at 60 kg × 5. */
export async function trainRoutine(db: Db, routineId: string, startedAt: string): Promise<string> {
  const id = await startWorkout(db, { routineId, now: startedAt });
  for (const exercise of (await getActiveWorkout(db))!.exercises) {
    for (const set of exercise.sets) {
      await updateSet(db, set.id, { weightKg: 60, reps: 5 });
      await completeSet(db, set.id, startedAt);
    }
  }
  await finishWorkout(db, id, new Date(Date.parse(startedAt) + 3_600_000).toISOString());
  return id;
}

/** Noon (UTC) of the Lisbon day `days` before today, so tests never sit on a day's edge. */
export function daysAgo(days: number): string {
  const today = Date.parse(`${toLisbonDate(new Date().toISOString())}T12:00:00Z`);
  return new Date(today - days * 86_400_000).toISOString();
}
