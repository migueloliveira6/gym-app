import { STANDARDS, type RankedKey, type Sex } from './standards';

export type LevelInfo = { level: 0 | 1 | 2 | 3 | 4 | 5; name: string; progress: number };

export const LEVEL_NAMES = ['Sem rank', 'Bronze', 'Prata', 'Ouro', 'Platina', 'Diamante'] as const;

export const MAX_LEVEL = 5;

/**
 * Continuous score from 0 to 5 for one lift. With ratio = e1RM / bodyweight and t1..t5 the
 * thresholds: below t1 the score is ratio / t1; between t_i and t_(i+1) it is i plus the fraction
 * of the way there; at or above t5 it is 5.
 */
export function liftScore(key: RankedKey, sex: Sex, e1rmKg: number, bodyweightKg: number): number {
  if (!(bodyweightKg > 0)) throw new RangeError(`bodyweight must be positive, got ${bodyweightKg}`);
  const t = STANDARDS[sex][key];
  const ratio = e1rmKg / bodyweightKg;

  if (ratio < t[0]) return Math.max(0, ratio / t[0]);
  for (let i = 1; i < t.length; i++) {
    if (ratio < t[i]) return i + (ratio - t[i - 1]) / (t[i] - t[i - 1]);
  }
  return MAX_LEVEL;
}

/** Level is floor(score); progress is the fraction towards the next level (1 at the top). */
export function levelOf(score: number): LevelInfo {
  const level = Math.min(MAX_LEVEL, Math.max(0, Math.floor(score))) as LevelInfo['level'];
  const progress = level === MAX_LEVEL ? 1 : Math.max(0, score - level);
  return { level, name: LEVEL_NAMES[level], progress };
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

/** Round up to 0.1, first dropping floating-point noise below 0.001 (0.35 * 80 = 28.000000000000004). */
function ceilToTenth(x: number): number {
  return Math.ceil(Math.round(x * 1000) / 100) / 10;
}
