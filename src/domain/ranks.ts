import { STANDARDS, type RankedKey, type Sex, type Thresholds } from './standards';

export type LevelInfo = { level: 0 | 1 | 2 | 3 | 4 | 5; name: string; progress: number };

export const LEVEL_NAMES = ['Sem rank', 'Bronze', 'Prata', 'Ouro', 'Platina', 'Diamante'] as const;

export const MAX_LEVEL = 5;

/**
 * Where a score is on the ladder the app shows: Bronze to Platina have three divisions each, so
 * there is always a step close by. `name` has the division and `progress` goes to the next step.
 */
export type StepInfo = LevelInfo & { step: number };

/** "Sem rank", "Bronze I", "Bronze II", … "Platina III", "Diamante". */
export const STEP_NAMES = [
  LEVEL_NAMES[0],
  ...LEVEL_NAMES.slice(1, MAX_LEVEL).flatMap((name) => ['I', 'II', 'III'].map((division) => `${name} ${division}`)),
  LEVEL_NAMES[MAX_LEVEL],
];

export const MAX_STEP = STEP_NAMES.length - 1;

/**
 * Continuous score from 0 to 5 against a row of thresholds. With ratio = e1RM / bodyweight and t1..t5 the
 * thresholds: below t1 the score is ratio / t1; between t_i and t_(i+1) it is i plus the fraction
 * of the way there; at or above t5 it is 5.
 */
export function scoreFor(t: Thresholds, e1rmKg: number, bodyweightKg: number): number {
  if (!(bodyweightKg > 0)) throw new RangeError(`bodyweight must be positive, got ${bodyweightKg}`);
  const ratio = e1rmKg / bodyweightKg;

  if (ratio < t[0]) return Math.max(0, ratio / t[0]);
  for (let i = 1; i < t.length; i++) {
    if (ratio < t[i]) return i + (ratio - t[i - 1]) / (t[i] - t[i - 1]);
  }
  return MAX_LEVEL;
}

/** The score of one of the ranked lifts. */
export function liftScore(key: RankedKey, sex: Sex, e1rmKg: number, bodyweightKg: number): number {
  return scoreFor(STANDARDS[sex][key], e1rmKg, bodyweightKg);
}

/** The e1RM in kg that reaches a score, rounded up to 0.1 kg so that lifting it really gets there. */
export function kgForScore(t: Thresholds, score: number, bodyweightKg: number): number {
  const level = Math.min(MAX_LEVEL, Math.floor(score));
  const ratio = score < 1 ? score * t[0] : level === MAX_LEVEL ? t[4] : t[level - 1] + (score - level) * (t[level] - t[level - 1]);
  return ceilToTenth(ratio * bodyweightKg);
}

/** Level is floor(score); progress is the fraction towards the next level (1 at the top). */
export function levelOf(score: number): LevelInfo {
  const level = Math.min(MAX_LEVEL, Math.max(0, Math.floor(score))) as LevelInfo['level'];
  const progress = level === MAX_LEVEL ? 1 : Math.max(0, score - level);
  return { level, name: LEVEL_NAMES[level], progress };
}

/** The step of a score. The tiny allowance is for floating point: 0.9999999999 is step 1, 1 + 2/3 is step 3. */
export function stepOf(score: number): StepInfo {
  const steps = (score - 1) * 3 + 1;
  const step = Math.min(MAX_STEP, Math.floor(steps + 1e-6));
  if (step < 1) return { ...levelOf(score), step: 0 };
  const level = (1 + Math.floor((step - 1) / 3)) as LevelInfo['level'];
  return { level, step, name: STEP_NAMES[step], progress: step === MAX_STEP ? 1 : Math.max(0, steps - step) };
}

/** The score where a step starts. */
export function scoreOfStep(step: number): number {
  return step === 0 ? 0 : 1 + (step - 1) / 3;
}

/** Mean of the lift scores; 0 when there are none. */
export function overallScore(scores: number[]): number {
  if (scores.length === 0) return 0;
  return scores.reduce((sum, s) => sum + s, 0) / scores.length;
}

/**
 * The e1RM in kg needed for the next level, rounded up to 0.1 kg so that reaching it really
 * levels up. Null at the top level.
 */
export function nextThresholdKg(key: RankedKey, sex: Sex, e1rmKg: number, bodyweightKg: number): number | null {
  const { level } = levelOf(liftScore(key, sex, e1rmKg, bodyweightKg));
  if (level === MAX_LEVEL) return null;
  return ceilToTenth(STANDARDS[sex][key][level] * bodyweightKg);
}

/** Round up to 0.1, ignoring floating-point noise (0.35 * 80 = 28.000000000000004). */
function ceilToTenth(x: number): number {
  return Math.ceil(x * 10 - 1e-6) / 10;
}
