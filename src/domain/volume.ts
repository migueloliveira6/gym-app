import type { SetInput } from './types';

/** A set counts for PRs, volume and ranks only if it is done, not a warm-up, and has reps and weight. */
export function isValidSet(s: SetInput): boolean {
  return s.completedAt !== null && !s.isWarmup && s.reps >= 1 && s.weightKg > 0;
}

export function setVolume(s: SetInput): number {
  return isValidSet(s) ? s.weightKg * s.reps : 0;
}

export function totalVolume(sets: SetInput[]): number {
  return sets.reduce((sum, s) => sum + setVolume(s), 0);
}
