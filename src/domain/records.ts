import { estimateE1rm } from './e1rm';
import type { PerformedSet, RecordKind } from './types';
import { isValidSet } from './volume';

/**
 * Walks the valid sets of one exercise in completedAt order and reports which ones were PRs.
 * A set is a 'heaviest' PR if its weight is strictly above every earlier set's, and an 'e1rm' PR
 * if its e1RM is strictly above every earlier e1RM. The first value ever is never a PR
 * (the first valid set, and the first set with an e1RM), so a first workout isn't full of medals.
 */
export function findRecords(sets: PerformedSet[]): { setId: string; kind: RecordKind }[] {
  const ordered = sets
    .filter(isValidSet)
    .sort((a, b) => compareIso(a.completedAt as string, b.completedAt as string));

  const records: { setId: string; kind: RecordKind }[] = [];
  let bestWeight: number | null = null;
  let bestE1rm: number | null = null;

  for (const s of ordered) {
    if (bestWeight !== null && s.weightKg > bestWeight) records.push({ setId: s.setId, kind: 'heaviest' });
    bestWeight = Math.max(bestWeight ?? 0, s.weightKg);

    const e1rm = estimateE1rm(s.weightKg, s.reps);
    if (e1rm === null) continue;
    if (bestE1rm !== null && e1rm > bestE1rm) records.push({ setId: s.setId, kind: 'e1rm' });
    bestE1rm = Math.max(bestE1rm ?? 0, e1rm);
  }
  return records;
}

function compareIso(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type BestMarks = {
  heaviest: { setId: string; weightKg: number; reps: number; completedAt: string } | null;
  e1rm: { setId: string; e1rm: number; weightKg: number; reps: number; completedAt: string } | null;
};

/**
 * The heaviest valid set and the best e1RM of one exercise, each from the first time it was
 * reached. Unlike findRecords, a first set counts: these are the current marks, not PRs beaten.
 */
export function bestMarks(sets: PerformedSet[]): BestMarks {
  const ordered = sets
    .filter(isValidSet)
    .sort((a, b) => compareIso(a.completedAt as string, b.completedAt as string));

  const marks: BestMarks = { heaviest: null, e1rm: null };
  for (const s of ordered) {
    const completedAt = s.completedAt as string;
    if (!marks.heaviest || s.weightKg > marks.heaviest.weightKg) {
      marks.heaviest = { setId: s.setId, weightKg: s.weightKg, reps: s.reps, completedAt };
    }
    const e1rm = estimateE1rm(s.weightKg, s.reps);
    if (e1rm !== null && (!marks.e1rm || e1rm > marks.e1rm.e1rm)) {
      marks.e1rm = { setId: s.setId, e1rm, weightKg: s.weightKg, reps: s.reps, completedAt };
    }
  }
  return marks;
}
