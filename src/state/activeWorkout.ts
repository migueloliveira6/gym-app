import { createStore, type StoreApi } from 'zustand/vanilla';

import type { Db } from '@/db/Db';
import * as repo from '@/db/repos/workouts';
import type { ActiveWorkout, WorkoutSummary } from '@/db/repos/workouts';
import { computeRanks, rankUps, type RankUp } from '@/domain/rankView';
import * as rest from '@/services/restTimer';

type Previous = { weightKg: number; reps: number }[];

/** An exercise block of the workout, and maybe one of its sets. */
export type Chosen = { exerciseId: string; setId?: string };

export type ActiveWorkoutState = {
  /** The active workout as last read from the database; null when there is none. */
  workout: ActiveWorkout | null;
  /** Last finished session's valid sets, by exercise id (the "Anterior" column). */
  previous: Record<string, Previous>;
  /** Summary of the workout just finished, for the end-of-workout screen. */
  lastSummary: WorkoutSummary | null;
  /** Ranks that went up with the workout just finished (overall first). */
  lastRankUps: RankUp[];
  /** When the rest in progress ends (ms since epoch); null when not resting. */
  restEndsAt: number | null;
  /** What the person went to look at; null follows the workout. Only for the screen, not saved. */
  chosen: Chosen | null;
  choose(chosen: Chosen | null): void;
  load(): Promise<void>;
  start(input: { routineId?: string; name?: string }): Promise<string>;
  /** Adds the exercise with an empty first set, and goes to it. */
  addExercise(exerciseId: string): Promise<void>;
  addSet(workoutExerciseId: string, init?: { weightKg?: number; reps?: number; isWarmup?: boolean }): Promise<void>;
  updateSet(setId: string, patch: { weightKg?: number; reps?: number; isWarmup?: boolean }): Promise<void>;
  /** Marks the set done, starts the rest of its exercise (routine's, else the default) and follows the workout again. */
  completeSet(setId: string): Promise<void>;
  uncompleteSet(setId: string): Promise<void>;
  removeSet(setId: string): Promise<void>;
  removeExercise(workoutExerciseId: string): Promise<void>;
  moveExercise(workoutExerciseId: string, by: -1 | 1): Promise<void>;
  updateNote(workoutExerciseId: string, note: string): Promise<void>;
  finish(): Promise<WorkoutSummary | null>;
  discard(): Promise<void>;
  /** Adds (or with a negative number takes) seconds to the rest; ends it if nothing is left. */
  adjustRest(seconds: number): Promise<void>;
  skipRest(): Promise<void>;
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
    async function refresh(resetPrevious = false, extra: Partial<ActiveWorkoutState> = {}) {
      const workout = await repo.getActiveWorkout(db);
      const previous = resetPrevious ? {} : { ...get().previous };
      for (const e of workout?.exercises ?? []) {
        if (!(e.exerciseId in previous)) previous[e.exerciseId] = await repo.lastPerformance(db, e.exerciseId, workout!.startedAt);
      }
      set({ workout, previous, ...extra });
    }

    /** Runs a database change, then reloads. */
    async function change(write: (workout: ActiveWorkout) => Promise<unknown>) {
      const workout = get().workout;
      if (!workout) throw new Error('no_active_workout');
      await write(workout);
      await refresh();
    }

    /** The rest for the exercise the set belongs to; 0 means no rest. */
    async function restSecondsFor(setId: string) {
      const exercise = get().workout?.exercises.find((e) => e.sets.some((s) => s.id === setId));
      return exercise?.restSeconds ?? (await rest.getDefaultRestSeconds(db));
    }

    async function stopRest() {
      await rest.cancelRest(db);
      set({ restEndsAt: null });
    }

    return {
      workout: null,
      previous: {},
      lastSummary: null,
      lastRankUps: [],
      restEndsAt: null,
      chosen: null,

      choose: (chosen) => set({ chosen }),

      async load() {
        const restEndsAt = await rest.restoreRest(db, Date.parse(now()));
        await refresh(true, { restEndsAt });
      },

      async start(input) {
        const id = await repo.startWorkout(db, { ...input, now: now() });
        await refresh(true, { chosen: null });
        return id;
      },

      async addExercise(exerciseId) {
        const workout = get().workout;
        if (!workout) throw new Error('no_active_workout');
        const id = await repo.addExercise(db, workout.id, exerciseId);
        await repo.addSet(db, id, { weightKg: 0, reps: 0 });
        await refresh(false, { chosen: { exerciseId: id } });
      },
      addSet: (workoutExerciseId, init) => change(() => repo.addSet(db, workoutExerciseId, init)),
      updateSet: (setId, patch) => change(() => repo.updateSet(db, setId, patch)),
      async completeSet(setId) {
        if (!get().workout) throw new Error('no_active_workout');
        const at = now();
        await repo.completeSet(db, setId, at);
        const seconds = await restSecondsFor(setId);
        let restEndsAt: number | null = null;
        if (seconds > 0) restEndsAt = await rest.startRest(db, seconds, Date.parse(at));
        else await rest.cancelRest(db);
        await refresh(false, { restEndsAt, chosen: null });
      },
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
        await rest.cancelRest(db);
        const ups = summary
          ? rankUps(await computeRanks(db, { excludeWorkoutId: workout.id }), await computeRanks(db))
          : [];
        set({ workout: null, previous: {}, lastSummary: summary, lastRankUps: ups, restEndsAt: null, chosen: null });
        return summary;
      },

      async discard() {
        const workout = get().workout;
        if (!workout) return;
        await repo.discardWorkout(db, workout.id);
        await rest.cancelRest(db);
        set({ workout: null, previous: {}, restEndsAt: null, chosen: null });
      },

      async adjustRest(seconds) {
        const endsAt = get().restEndsAt;
        if (endsAt === null) return;
        const nowMs = Date.parse(now());
        const left = endsAt + seconds * 1000 - nowMs;
        if (left <= 0) return stopRest();
        set({ restEndsAt: await rest.startRest(db, left / 1000, nowMs) });
      },

      skipRest: stopRest,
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
