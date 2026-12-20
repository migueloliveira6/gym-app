/** One set as the domain sees it. `completedAt` is an ISO 8601 UTC string, or null while not done. */
export type SetInput = {
  weightKg: number;
  reps: number;
  isWarmup: boolean;
  completedAt: string | null;
};

export type PerformedSet = SetInput & { setId: string };

export type RecordKind = 'heaviest' | 'e1rm';
