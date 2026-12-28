import type { Db } from '@/db/Db';
import { newId } from '@/db/ids';
import { latestBodyweight, listBodyweight } from '@/db/repos/bodyweight';
import { latestCoachPlan, saveCoachPlan } from '@/db/repos/coachPlans';
import { listExercises } from '@/db/repos/exercises';
import { exerciseSessions, lastDoneByExercise, setsByExercise, trainingDays } from '@/db/repos/history';
import { createRoutine, listRoutines } from '@/db/repos/routines';
import { getSetting } from '@/db/repos/settings';

import { toLisbonDate } from '../dates';
import { rankScale } from '../exerciseStandards';
import { bestE1rm, computeRanks } from '../rankView';
import { RANKED_KEYS, RANKED_NAMES, type RankedKey, type Sex } from '../standards';
import { gridStart } from '../trainingDays';
import { acceptSuggestion, rejectSuggestion, suggestionsFor, type Answerable, type Suggestion } from './adapt';
import { buildMeals, nutritionTargets } from './nutrition';
import { buildTraining } from './training';
import type { CoachAnswers, CoachInputs, CoachPlan, Experience } from './types';

/**
 * The coach with the database: reads what the app knows, keeps the plans, and hands the weights to
 * the workout. The rules themselves are in training.ts, nutrition.ts and adapt.ts.
 */

/** Goes up when the rules change. Old plans keep the number they were made with, and their content. */
export const ENGINE_VERSION = 1;

/** Strength from before this says little about today. */
const CURRENT_WEEKS = 12;
/** Kcal under this are the same calories: the two weeks of the trend do not start over. */
const SAME_KCAL = 100;
const WEEK_MS = 7 * 86_400_000;

const weeksBefore = (now: string, weeks: number) => new Date(Date.parse(now) - weeks * WEEK_MS).toISOString();

/** The current e1RM of the main lifts, and of every exercise: its own, else what its main lift says. */
async function currentStrength(db: Db, now: string) {
  const since = weeksBefore(now, CURRENT_WEEKS);
  const [exercises, done] = await Promise.all([listExercises(db), setsByExercise(db)]);
  const recent = done.map((d) => ({ ...d, sets: d.sets.filter((s) => s.completedAt !== null && s.completedAt >= since) }));
  const lifts = Object.fromEntries(
    RANKED_KEYS.map((key) => [key, bestE1rm(recent.filter((d) => d.exercise.rankedKey === key).flatMap((d) => d.sets))]),
  ) as Record<RankedKey, number | null>;

  const own = new Map(recent.map((d) => [d.exercise.id, bestE1rm(d.sets)]));
  const byExercise: Record<string, number> = {};
  for (const exercise of exercises) {
    const scale = rankScale(exercise);
    const lift = scale && lifts[scale.lift];
    const e1rm = own.get(exercise.id) ?? (lift ? lift * scale.factor : null);
    if (e1rm) byExercise[exercise.id] = e1rm;
  }
  return { lifts, byExercise };
}

export type CoachFacts = {
  sex: Sex | null;
  bodyweightKg: number | null;
  lifts: { name: string; e1rm: number | null }[];
  /** Average of the last 4 weeks. */
  workoutsPerWeek: number;
  /** What the overall rank suggests; null without one. */
  experience: Experience | null;
  /** The answers of the last plan. */
  last: CoachInputs | null;
};

async function readSex(db: Db): Promise<Sex | null> {
  const sex = await getSetting(db, 'sex');
  return sex === 'male' || sex === 'female' ? sex : null;
}

/** Everything the questionnaire can fill in by itself. */
export async function coachFacts(db: Db, now: string): Promise<CoachFacts> {
  const [sex, bodyweightKg, { lifts }, days, ranks, plan] = await Promise.all([
    readSex(db),
    latestBodyweight(db),
    currentStrength(db, now),
    trainingDays(db, toLisbonDate(weeksBefore(now, 4))),
    computeRanks(db),
    latestCoachPlan(db),
  ]);
  const level = ranks.status === 'ok' && ranks.lifts.some((l) => l.e1rm !== null) ? ranks.overall.level : null;
  return {
    sex,
    bodyweightKg,
    lifts: RANKED_KEYS.map((key) => ({ name: RANKED_NAMES[key], e1rm: lifts[key] })),
    workoutsPerWeek: days.length / 4,
    // Up to Bronze, Prata, and Ouro or more.
    experience: level === null ? null : level <= 1 ? 'beginner' : level === 2 ? 'intermediate' : 'advanced',
    last: plan?.inputs ?? null,
  };
}

/** The training half, with today's strength. */
async function train(db: Db, inputs: CoachInputs, variant: number, now: string): Promise<CoachPlan['training']> {
  const [{ byExercise }, all] = await Promise.all([currentStrength(db, now), listExercises(db, { includeArchived: true })]);
  const unavailable = all.filter((e) => e.archived).map((e) => e.id);
  return { ...buildTraining(inputs, byExercise, { variant, unavailable }), since: now, routineIds: [] };
}

/** Makes a plan from the answers and saves it as the one to follow. The older ones stay. */
export async function createPlan(db: Db, answers: CoachAnswers, now: string): Promise<CoachPlan> {
  const [sex, bodyweightKg, previous] = await Promise.all([readSex(db), latestBodyweight(db), latestCoachPlan(db)]);
  if (!sex || !bodyweightKg) throw new Error('missing_body');

  const inputs: CoachInputs = { ...answers, sex, bodyweightKg, kcalAdjust: previous?.inputs.kcalAdjust ?? 0 };
  const macros = nutritionTargets(inputs);
  const before = previous?.targets;
  const since = before && macros && Math.abs(before.kcal - macros.kcal) < SAME_KCAL ? before.since : now;
  const plan: CoachPlan = {
    id: newId(),
    createdAt: now,
    engineVersion: ENGINE_VERSION,
    inputs,
    training: await train(db, inputs, 0, now),
    nutrition: buildMeals(inputs, macros),
    targets: macros && { ...macros, since },
  };
  await saveCoachPlan(db, plan);
  return plan;
}

/** The same plan with the next exercise in every slot. Its routines no longer match, so it lets go of them. */
export async function varyExercises(db: Db, plan: CoachPlan, now: string): Promise<CoachPlan> {
  const varied = { ...plan, training: await train(db, plan.inputs, plan.training.variant + 1, now) };
  await saveCoachPlan(db, varied);
  return varied;
}

/** Adds one routine for each day (the caller confirms first). Never touches the routines already there. */
export async function createRoutines(db: Db, plan: CoachPlan): Promise<CoachPlan> {
  return db.transaction(async () => {
    // The routines of an older plan stay: these get a number ("Treinador 2: Dia A · Superior").
    const taken = (await listRoutines(db)).map((r) => r.name);
    let prefix = 'Treinador';
    for (let n = 2; taken.some((name) => name.startsWith(`${prefix}: `)); n++) prefix = `Treinador ${n}`;

    const routineIds: string[] = [];
    for (const { name, exercises } of plan.training.days) {
      const items = exercises.map(({ exerciseId, targetSets, targetReps, restSeconds }) => ({ exerciseId, targetSets, targetReps, restSeconds }));
      routineIds.push(await createRoutine(db, { name: `${prefix}: ${name}`, items }));
    }
    const linked = { ...plan, training: { ...plan.training, routineIds } };
    await saveCoachPlan(db, linked);
    return linked;
  });
}

/** What the coach suggests now for the plan being followed. */
export async function weekSuggestions(db: Db, plan: CoachPlan, now: string): Promise<Suggestion[]> {
  const today = toLisbonDate(now);
  const ids = [...new Set(plan.training.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)))];
  const [weighIns, workoutDays, sessions] = await Promise.all([
    listBodyweight(db, 30),
    trainingDays(db, gridStart(today, 3)),
    Promise.all(ids.map(async (id) => [id, await exerciseSessions(db, id)] as const)),
  ]);
  const working = sessions.map(([id, list]) => {
    const valid = list.map((s) => ({ startedAt: s.startedAt, sets: s.sets.filter((x) => !x.isWarmup && x.weightKg > 0 && x.reps > 0) }));
    return [id, valid.filter((s) => s.sets.length > 0)] as const;
  });
  return suggestionsFor(plan, { today, weighIns, workoutDays, sessions: Object.fromEntries(working) });
}

/** Saves the answer to a suggestion and returns the plan to follow: a new one when it has fewer days. */
export async function answerSuggestion(
  db: Db,
  plan: CoachPlan,
  suggestion: Answerable,
  accepted: boolean,
  now: string,
): Promise<CoachPlan> {
  if (accepted && suggestion.kind === 'days') return createPlan(db, { ...plan.inputs, days: suggestion.days }, now);
  const answered = accepted && suggestion.kind !== 'days' ? acceptSuggestion(plan, suggestion, now) : rejectSuggestion(plan, suggestion, now);
  await saveCoachPlan(db, answered);
  return answered;
}

/**
 * The sets to suggest in a workout started from one of the plan's routines, by exercise: those whose
 * weight was decided after the exercise was last done. The others go on from last time.
 */
export async function coachSets(db: Db, routineId: string | null): Promise<Record<string, { weightKg: number; reps: number }[]>> {
  const training = routineId === null ? undefined : (await latestCoachPlan(db))?.training;
  const day = training?.days[training.routineIds.indexOf(routineId!)];
  if (!training || !day) return {};
  const lastDone = await lastDoneByExercise(db);
  return Object.fromEntries(
    day.exercises.flatMap((e) =>
      e.weightKg !== null && (e.weightAt ?? training.since) > (lastDone[e.exerciseId]?.startedAt ?? '')
        ? [[e.exerciseId, Array(e.targetSets).fill({ weightKg: e.weightKg, reps: e.targetReps })]]
        : [],
    ),
  );
}
