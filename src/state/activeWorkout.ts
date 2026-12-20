import { createStore, type StoreApi } from 'zustand/vanilla';

import type { Db } from '@/db/Db';
import * as repo from '@/db/repos/workouts';
import type { ActiveWorkout, WorkoutSummary } from '@/db/repos/workouts';

type Previous = { weightKg: number; reps: number }[];

export type ActiveWorkoutState = {
  /** The active workout as last read from the database; null when there is none. */
  workout: ActiveWorkout | null;
  /** Last finished session's valid sets, by exercise id (the "Anterior" column). */
  previous: Record<string, Previous>;
  /** Summary of the workout just finished, for the end-of-workout screen. */
  lastSummary: WorkoutSummary | null;
  load(): Promise<void>;
  start(input: { routineId?: string; name?: string }): Promise<string>;
  addExercise(exerciseId: string): Promise<void>;
  addSet(workoutExerciseId: string, init?: { weightKg?: number; reps?: number; isWarmup?: boolean }): Promise<void>;
  updateSet(setId: string, patch: { weightKg?: number; reps?: number; isWarmup?: boolean }): Promise<void>;
  completeSet(setId: string): Promise<void>;
  uncompleteSet(setId: string): Promise<void>;
  removeSet(setId: string): Promise<void>;
  removeExercise(workoutExerciseId: string): Promise<void>;
  moveExercise(workoutExerciseId: string, by: -1 | 1): Promise<void>;
  updateNote(workoutExerciseId: string, note: string): Promise<void>;
  finish(): Promise<WorkoutSummary | null>;
  discard(): Promise<void>;
};

/**
 * The active workout, cached for the UI. The database is the source of truth: every action
 * writes to SQLite first and only then re-reads the workout into the store, so closing the app at
 * any moment loses nothing. If the write fails, the store is left untouched and the error is thrown.
 */
export function createActiveWorkoutStore(
  db: Db,
  now: () => string = () => new Date().toISOString(),
): StoreApi<ActiveWorkoutState> {
  return createStore<ActiveWorkoutState>()((set, get) => {
    /** Re-reads the workout (and any missing "Anterior" data) and publishes both in one update. */
    async function refresh(resetPrevious = false) {
      const workout = await repo.getActiveWorkout(db);
      const previous = resetPrevious ? {} : { ...get().previous };
      for (const e of workout?.exercises ?? []) {
        if (!(e.exerciseId in previous)) previous[e.exerciseId] = await repo.lastPerformance(db, e.exerciseId, workout!.startedAt);
      }
      set({ workout, previous });
    }

    /** Runs a database change, then reloads. */
    async function change(write: (workout: ActiveWorkout) => Promise<unknown>) {
      const workout = get().workout;
      if (!workout) throw new Error('no_active_workout');
      await write(workout);
      await refresh();
    }

    return {
      workout: null,
      previous: {},
      lastSummary: null,

      load: () => refresh(true),

      async start(input) {
        const id = await repo.startWorkout(db, { ...input, now: now() });
        await refresh(true);
        return id;
      },

      addExercise: (exerciseId) => change((w) => repo.addExercise(db, w.id, exerciseId)),
      addSet: (workoutExerciseId, init) => change(() => repo.addSet(db, workoutExerciseId, init)),
      updateSet: (setId, patch) => change(() => repo.updateSet(db, setId, patch)),
      completeSet: (setId) => change(() => repo.completeSet(db, setId, now())),
      uncompleteSet: (setId) => change(() => repo.uncompleteSet(db, setId)),
      removeSet: (setId) => change(() => repo.removeSet(db, setId)),
      removeExercise: (workoutExerciseId) => change(() => repo.removeExercise(db, workoutExerciseId)),
      updateNote: (workoutExerciseId, note) => change(() => repo.updateExerciseNote(db, workoutExerciseId, note)),

      moveExercise: (workoutExerciseId, by) =>
        change(async (w) => {
          const ids = w.exercises.map((e) => e.id);
          const from = ids.indexOf(workoutExerciseId);
          const to = from + by;
          if (from < 0 || to < 0 || to >= ids.length) return;
          [ids[from], ids[to]] = [ids[to], ids[from]];
          await repo.reorderExercises(db, w.id, ids);
        }),

      async finish() {
        const workout = get().workout;
        if (!workout) throw new Error('no_active_workout');
        const summary = await repo.finishWorkout(db, workout.id, now());
        set({ workout: null, previous: {}, lastSummary: summary });
        return summary;
      },

      async discard() {
        const workout = get().workout;
        if (!workout) return;
        await repo.discardWorkout(db, workout.id);
        set({ workout: null, previous: {} });
      },
    };
  });
}

const stores = new WeakMap<Db, StoreApi<ActiveWorkoutState>>();

/** The one store per database that the screens share. */
export function activeWorkoutStoreFor(db: Db): StoreApi<ActiveWorkoutState> {
  let store = stores.get(db);
  if (!store) {
    store = createActiveWorkoutStore(db);
    stores.set(db, store);
  }
  return store;
}
