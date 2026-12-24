import type { ActiveExercise, ActiveSet } from '@/db/repos/workouts';

/**
 * What the workout screen shows, one exercise at a time. Everything comes from the sets in the
 * database, so it is the same after the app is closed or killed.
 */

/** Exercises that can be done with no weight. */
export const BODYWEIGHT_EQUIPMENT = 'body only';

type Values = { weightKg: number; reps: number };
type SetOf = { exercise: ActiveExercise; set: ActiveSet };

export const pendingSet = (exercise: ActiveExercise): ActiveSet | null => exercise.sets.find((s) => s.completedAt === null) ?? null;

/** The set done most recently in the workout. */
export function lastCompleted(exercises: ActiveExercise[]): SetOf | null {
  let last: SetOf | null = null;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (set.completedAt !== null && set.completedAt >= (last?.set.completedAt ?? '')) last = { exercise, set };
    }
  }
  return last;
}

/**
 * The exercise to be on: the one of the last set done while it has sets to do, else the next one
 * that has (going round to the start). With nothing left to do, the one of the last set done.
 */
export function currentExercise(exercises: ActiveExercise[]): ActiveExercise | null {
  const last = lastCompleted(exercises)?.exercise;
  const from = last ? exercises.indexOf(last) : 0;
  const inOrder = [...exercises.slice(from), ...exercises.slice(0, from)];
  return inOrder.find(pendingSet) ?? inOrder[0] ?? null;
}

/** The set that comes next, or null when nothing is left to do. */
export function nextSet(exercises: ActiveExercise[]): SetOf | null {
  const exercise = currentExercise(exercises);
  const set = exercise && pendingSet(exercise);
  return exercise && set ? { exercise, set } : null;
}

type WithSets = { sets: { id: string; isWarmup: boolean }[] };

/** Which working set it is ("2 de 3"), leaving warm-ups out; 0 for a warm-up. */
export function workingNumber(exercise: WithSets, setId: string): { number: number; total: number } {
  const working = exercise.sets.filter((s) => !s.isWarmup);
  return { number: working.findIndex((s) => s.id === setId) + 1, total: working.length };
}

/** "Série 2", or "Aquecimento" (numbered when there are several). */
export function setTitle(exercise: WithSets, setId: string): string {
  const { number } = workingNumber(exercise, setId);
  if (number > 0) return `Série ${number}`;
  const warmups = exercise.sets.filter((s) => s.isWarmup);
  return warmups.length > 1 ? `Aquecimento ${warmups.findIndex((s) => s.id === setId) + 1}` : 'Aquecimento';
}

export type ShownValues = {
  /** Null: nothing written and nothing to suggest. */
  weightKg: number | null;
  reps: number | null;
  /** Which of the two are only a suggestion: not saved until ✓. */
  suggested: { weightKg: boolean; reps: boolean };
};

/**
 * The values to show for a set. What was written always wins; an empty value is suggested from the
 * last working set done today in this block, else from the same working set of last time (`previous`).
 */
export function shownValues(exercise: ActiveExercise, set: ActiveSet, previous: Values[]): ShownValues {
  const guess = set.isWarmup || set.completedAt !== null ? null : suggestion(exercise, set, previous);
  // 0 kg is "not written yet", except once a bodyweight exercise has its reps.
  const weightWritten =
    set.weightKg > 0 || set.completedAt !== null || (set.reps > 0 && exercise.equipment === BODYWEIGHT_EQUIPMENT);
  const repsWritten = set.reps > 0;
  return {
    weightKg: weightWritten ? set.weightKg : (guess?.weightKg ?? null),
    reps: repsWritten ? set.reps : (guess?.reps ?? null),
    suggested: { weightKg: !weightWritten && guess !== null, reps: !repsWritten && guess !== null },
  };
}

function suggestion(exercise: ActiveExercise, set: ActiveSet, previous: Values[]): Values | null {
  const doneToday = lastCompleted([{ ...exercise, sets: exercise.sets.filter((s) => !s.isWarmup) }])?.set;
  return doneToday ?? previous[workingNumber(exercise, set.id).number - 1] ?? null;
}
