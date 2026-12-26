import type { Db } from '@/db/Db';
import { latestBodyweight } from '@/db/repos/bodyweight';
import type { Exercise } from '@/db/repos/exercises';
import { setsByExercise, type ExerciseSets } from '@/db/repos/history';
import { getSetting } from '@/db/repos/settings';

import { estimateE1rm } from './e1rm';
import { rankScale } from './exerciseStandards';
import { kgForScore, MAX_LEVEL, MAX_STEP, overallScore, scoreFor, scoreOfStep, stepOf, type StepInfo } from './ranks';
import { RANKED_KEYS, RANKED_NAMES, STANDARDS, type RankedKey, type Sex, type Thresholds } from './standards';
import type { PerformedSet } from './types';
import { isValidSet } from './volume';

export type Rank = {
  /** The ranked lift's key, or the exercise's id. */
  key: string;
  name: string;
  /** Best e1RM; null with no valid set of up to 12 reps. */
  e1rm: number | null;
  ratio: number | null;
  score: number;
  level: StepInfo;
  /** The e1RM needed for the next division; null at the top. */
  nextTargetKg: number | null;
  /** The e1RM needed for the next whole level (Prata, Ouro…); null at the top. */
  nextLevelKg: number | null;
};

/** One of the five main lifts: counts the best of every exercise linked to it. */
export type RankedLift = Rank & { key: RankedKey };

export type RanksMissing = { status: 'missing_bodyweight' | 'missing_sex' };

export type RanksView =
  | RanksMissing
  | {
      status: 'ok';
      /** Mean of the main lifts done so far. */
      overall: StepInfo;
      lifts: RankedLift[];
      /** The other exercises with a rank, from the highest to the lowest. */
      exercises: Rank[];
    };

type Body = { status: 'ok'; bodyweightKg: number; sex: Sex };

/** Best e1RM of the valid sets, or null if none has one (all over 12 reps, or no sets). */
function bestE1rm(sets: PerformedSet[]): number | null {
  let best: number | null = null;
  for (const s of sets.filter(isValidSet)) {
    const e1rm = estimateE1rm(s.weightKg, s.reps);
    if (e1rm !== null && (best === null || e1rm > best)) best = e1rm;
  }
  return best;
}

/** Never compute with a value missing: without bodyweight or sex this says which is missing instead. */
function checkBody(bodyweightKg: number | null, sex: string | null): Body | RanksMissing {
  if (!(bodyweightKg !== null && bodyweightKg > 0)) return { status: 'missing_bodyweight' };
  if (sex !== 'male' && sex !== 'female') return { status: 'missing_sex' };
  return { status: 'ok', bodyweightKg, sex };
}

async function readBody(db: Db): Promise<Body | RanksMissing> {
  const [bodyweightKg, sex] = await Promise.all([latestBodyweight(db), getSetting(db, 'sex')]);
  return checkBody(bodyweightKg, sex);
}

function rankOf<Key extends string>(
  { key, name, lift, factor, sets }: { key: Key; name: string; lift: RankedKey; factor: number; sets: PerformedSet[] },
  { bodyweightKg, sex }: Body,
): Rank & { key: Key } {
  const thresholds = STANDARDS[sex][lift].map((t) => t * factor) as Thresholds;
  const e1rm = bestE1rm(sets);
  const score = e1rm === null ? 0 : scoreFor(thresholds, e1rm, bodyweightKg);
  const level = stepOf(score);
  return {
    key,
    name,
    e1rm,
    ratio: e1rm === null ? null : e1rm / bodyweightKg,
    score,
    level,
    nextTargetKg: level.step === MAX_STEP ? null : kgForScore(thresholds, scoreOfStep(level.step + 1), bodyweightKg),
    nextLevelKg: level.level === MAX_LEVEL ? null : kgForScore(thresholds, level.level + 1, bodyweightKg),
  };
}

function liftRank(key: RankedKey, done: ExerciseSets[], body: Body): RankedLift {
  const sets = done.filter((d) => d.exercise.rankedKey === key).flatMap((d) => d.sets);
  return rankOf({ key, name: RANKED_NAMES[key], lift: key, factor: 1, sets }, body);
}

/** The ranks from the exercises done, the latest bodyweight and the table (sex). */
export function buildRanksView(input: { bodyweightKg: number | null; sex: string | null; done: ExerciseSets[] }): RanksView {
  const body = checkBody(input.bodyweightKg, input.sex);
  if (body.status !== 'ok') return body;

  const lifts = RANKED_KEYS.map((key) => liftRank(key, input.done, body));
  const exercises: Rank[] = [];
  for (const { exercise, sets } of input.done) {
    const scale = exercise.rankedKey || exercise.archived ? null : rankScale(exercise);
    if (scale) exercises.push(rankOf({ key: exercise.id, name: exercise.name, ...scale, sets }, body));
  }
  return {
    status: 'ok',
    overall: stepOf(overallScore(lifts.filter((l) => l.e1rm !== null).map((l) => l.score))),
    lifts,
    exercises: exercises.filter((e) => e.e1rm !== null).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
  };
}

/** The ranks now, or before a given workout (`excludeWorkoutId`), for the end-of-workout summary. */
export async function computeRanks(db: Db, opts: { excludeWorkoutId?: string } = {}): Promise<RanksView> {
  const [bodyweightKg, sex, done] = await Promise.all([latestBodyweight(db), getSetting(db, 'sex'), setsByExercise(db, opts)]);
  return buildRanksView({ bodyweightKg, sex, done });
}

/** The rank of one exercise, done or not (its lift's, when linked to one); null when it cannot have one. */
export async function exerciseRank(db: Db, exercise: Exercise): Promise<RanksMissing | { status: 'ok'; rank: Rank } | null> {
  const scale = rankScale(exercise);
  if (!scale) return null;
  const body = await readBody(db);
  if (body.status !== 'ok') return body;
  const done = await setsByExercise(db);
  if (exercise.rankedKey) return { status: 'ok', rank: liftRank(exercise.rankedKey, done, body) };
  const sets = done.find((d) => d.exercise.id === exercise.id)?.sets ?? [];
  return { status: 'ok', rank: rankOf({ key: exercise.id, name: exercise.name, ...scale, sets }, body) };
}

/** `key` is 'overall', a ranked lift or an exercise id; `from` and `to` are steps (STEP_NAMES). */
export type RankUp = { key: string; name: string; from: number; to: number };

/** The steps that went up from `before` to `after`: the overall rank first, then the lifts, then the other exercises. */
export function rankUps(before: RanksView, after: RanksView): RankUp[] {
  if (before.status !== 'ok' || after.status !== 'ok') return [];
  const old = new Map([...before.lifts, ...before.exercises].map((r) => [r.key, r.level.step]));
  return [
    { key: 'overall', name: 'Geral', from: before.overall.step, to: after.overall.step },
    ...[...after.lifts, ...after.exercises].map((r) => ({ key: r.key, name: r.name, from: old.get(r.key) ?? 0, to: r.level.step })),
  ].filter((up) => up.to > up.from);
}
