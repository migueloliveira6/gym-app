import type { Db } from '@/db/Db';
import { latestBodyweight } from '@/db/repos/bodyweight';
import { setsByRankedKey } from '@/db/repos/history';
import { getSetting } from '@/db/repos/settings';

import { estimateE1rm } from './e1rm';
import { kgForScore, liftScore, MAX_STEP, overallScore, scoreOfStep, stepOf, type StepInfo } from './ranks';
import { RANKED_KEYS, RANKED_NAMES, STANDARDS, type RankedKey } from './standards';
import type { PerformedSet } from './types';
import { isValidSet } from './volume';

export type RankedLift = {
  key: RankedKey;
  name: string;
  /** Best e1RM over every exercise linked to the lift; null with no valid set of up to 12 reps. */
  e1rm: number | null;
  ratio: number | null;
  score: number;
  level: StepInfo;
  /** The e1RM needed for the next division; null at the top. */
  nextTargetKg: number | null;
};

export type RanksView =
  | { status: 'missing_bodyweight' | 'missing_sex' }
  | { status: 'ok'; overall: StepInfo; lifts: RankedLift[] };

/** Best e1RM of the valid sets, or null if none has one (all over 12 reps, or no sets). */
function bestE1rm(sets: PerformedSet[]): number | null {
  let best: number | null = null;
  for (const s of sets.filter(isValidSet)) {
    const e1rm = estimateE1rm(s.weightKg, s.reps);
    if (e1rm !== null && (best === null || e1rm > best)) best = e1rm;
  }
  return best;
}

/**
 * The ranks from the sets, the latest bodyweight and the table (sex). Never computes with a value
 * missing: without bodyweight or sex it says which is missing instead.
 */
export function buildRanksView(input: {
  bodyweightKg: number | null;
  sex: string | null;
  sets: Partial<Record<RankedKey, PerformedSet[]>>;
}): RanksView {
  const { bodyweightKg, sex } = input;
  if (!(bodyweightKg !== null && bodyweightKg > 0)) return { status: 'missing_bodyweight' };
  if (sex !== 'male' && sex !== 'female') return { status: 'missing_sex' };

  const lifts = RANKED_KEYS.map((key): RankedLift => {
    const e1rm = bestE1rm(input.sets[key] ?? []);
    const score = e1rm === null ? 0 : liftScore(key, sex, e1rm, bodyweightKg);
    const level = stepOf(score);
    return {
      key,
      name: RANKED_NAMES[key],
      e1rm,
      ratio: e1rm === null ? null : e1rm / bodyweightKg,
      score,
      level,
      nextTargetKg: level.step === MAX_STEP ? null : kgForScore(STANDARDS[sex][key], scoreOfStep(level.step + 1), bodyweightKg),
    };
  });
  const scored = lifts.filter((l) => l.e1rm !== null).map((l) => l.score);
  return { status: 'ok', overall: stepOf(overallScore(scored)), lifts };
}

/** The ranks now, or before a given workout (`excludeWorkoutId`), for the end-of-workout summary. */
export async function computeRanks(db: Db, opts: { excludeWorkoutId?: string } = {}): Promise<RanksView> {
  const [bodyweightKg, sex, sets] = await Promise.all([
    latestBodyweight(db),
    getSetting(db, 'sex'),
    setsByRankedKey(db, opts),
  ]);
  return buildRanksView({ bodyweightKg, sex, sets });
}

/** `from` and `to` are steps (STEP_NAMES). */
export type RankUp = { key: RankedKey | 'overall'; from: number; to: number };

/** The steps that went up from `before` to `after`: the overall rank first, then the lifts. */
export function rankUps(before: RanksView, after: RanksView): RankUp[] {
  if (before.status !== 'ok' || after.status !== 'ok') return [];
  const ups: RankUp[] = [];
  if (after.overall.step > before.overall.step) {
    ups.push({ key: 'overall', from: before.overall.step, to: after.overall.step });
  }
  for (const lift of after.lifts) {
    const from = before.lifts.find((l) => l.key === lift.key)?.level.step ?? 0;
    if (lift.level.step > from) ups.push({ key: lift.key, from, to: lift.level.step });
  }
  return ups;
}
