import { useStore } from 'zustand';

import { useDb } from '@/db/DbContext';

import { activeWorkoutStoreFor, type ActiveWorkoutState } from './activeWorkout';

/** The shared active-workout store for the app's database. */
export function useActiveWorkoutStore() {
  return activeWorkoutStoreFor(useDb());
}

/** Subscribes a component to part of the active-workout store. */
export function useActiveWorkout<T>(selector: (state: ActiveWorkoutState) => T): T {
  return useStore(useActiveWorkoutStore(), selector);
}
