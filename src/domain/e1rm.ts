/** Above this many reps the Epley estimate is too unreliable, so there is none. */
export const MAX_E1RM_REPS = 12;

/**
 * Estimated one-rep max (Epley): weight * (1 + reps / 30), rounded to 0.1 kg.
 * One rep is the weight itself. Returns null for no weight, no reps or more than 12 reps.
 */
export function estimateE1rm(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps < 1 || reps > MAX_E1RM_REPS) return null;
  const e1rm = reps === 1 ? weightKg : weightKg * (1 + reps / 30);
  return Math.round(e1rm * 10) / 10;
}
