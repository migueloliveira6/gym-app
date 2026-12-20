import type { Db } from '@/db/Db';
import { seedExercises, type SeedExercise } from '@/db/repos/exercises';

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
