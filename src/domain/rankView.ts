import type { Db } from '@/db/Db';
import { latestBodyweight } from '@/db/repos/bodyweight';
import type { Exercise } from '@/db/repos/exercises';
import { getWorkoutDetail, setsByExercise, type ExerciseSets } from '@/db/repos/history';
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
export function bestE1rm(sets: PerformedSet[]): number | null {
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

/** The rank of an exercise, done or not (its lift's, when linked to one); null when it cannot have one. */
function rankIn(done: ExerciseSets[], exercise: Exercise, body: Body): Rank | null {
  if (exercise.rankedKey) return liftRank(exercise.rankedKey, done, body);
  const scale = rankScale(exercise);
  if (!scale) return null;
  const sets = done.find((d) => d.exercise.id === exercise.id)?.sets ?? [];
  return rankOf({ key: exercise.id, name: exercise.name, ...scale, sets }, body);
}

/** The ranks from the exercises done, the latest bodyweight and the table (sex). */
export function buildRanksView(input: { bodyweightKg: number | null; sex: string | null; done: ExerciseSets[] }): RanksView {
  const body = checkBody(input.bodyweightKg, input.sex);
  if (body.status !== 'ok') return body;

  const lifts = RANKED_KEYS.map((key) => liftRank(key, input.done, body));
  const exercises = input.done
    .filter(({ exercise }) => !exercise.rankedKey && !exercise.archived)
    .map(({ exercise }) => rankIn(input.done, exercise, body))
    .filter((rank) => rank !== null && rank.e1rm !== null) as Rank[];
  return {
    status: 'ok',
    overall: stepOf(overallScore(lifts.filter((l) => l.e1rm !== null).map((l) => l.score))),
    lifts,
    exercises: exercises.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
  };
}

/** The ranks now, or before a given workout (`excludeWorkoutId`), for the end-of-workout summary. */
export async function computeRanks(db: Db, opts: { excludeWorkoutId?: string } = {}): Promise<RanksView> {
  const [bodyweightKg, sex, done] = await Promise.all([latestBodyweight(db), getSetting(db, 'sex'), setsByExercise(db, opts)]);
  return buildRanksView({ bodyweightKg, sex, done });
}

/** The rank of one exercise, for its page; null when it cannot have one. */
export async function exerciseRank(db: Db, exercise: Exercise): Promise<RanksMissing | { status: 'ok'; rank: Rank } | null> {
  if (!rankScale(exercise)) return null;
  const body = await readBody(db);
  if (body.status !== 'ok') return body;
  const rank = rankIn(await setsByExercise(db), exercise, body);
  return rank && { status: 'ok', rank };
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

export type WorkoutRanks = {
  status: 'ok';
  /** Null until one of the five main lifts is done. */
  overall: StepInfo | null;
  /** The best news: the overall rank if it went up, else the highest rank reached; null when nothing went up. */
  best: RankUp | null;
  /** The exercises of the workout, in order. `from` is the step they were at, for the ones that went up. */
  exercises: { exercise: Exercise; rank: Rank | null; from: number | null }[];
};

/** The rank of each exercise of a finished workout, compared with how it was before that workout. */
export async function workoutRanks(db: Db, workoutId: string): Promise<RanksMissing | WorkoutRanks> {
  const body = await readBody(db);
  if (body.status !== 'ok') return body;
  const [detail, before, after] = await Promise.all([
    getWorkoutDetail(db, workoutId),
    setsByExercise(db, { excludeWorkoutId: workoutId }),
    setsByExercise(db),
  ]);

  const view = buildRanksView({ ...body, done: after });
  const ups = rankUps(buildRanksView({ ...body, done: before }), view);
  const ids = [...new Set(detail?.exercises.map((e) => e.exerciseId))];
  const exercises = ids.flatMap((id) => after.filter((d) => d.exercise.id === id).map((d) => d.exercise));
  return {
    status: 'ok',
    overall: view.status === 'ok' && view.lifts.some((l) => l.e1rm !== null) ? view.overall : null,
    best: ups.find((up) => up.key === 'overall') ?? [...ups].sort((a, b) => b.to - a.to)[0] ?? null,
    exercises: exercises.map((exercise) => ({
      exercise,
      rank: rankIn(after, exercise, body),
      from: ups.find((up) => up.key === (exercise.rankedKey ?? exercise.id))?.from ?? null,
    })),
  };
}
