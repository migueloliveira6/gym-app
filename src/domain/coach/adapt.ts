import { toLisbonDate } from '../dates';
import { formatKg } from '../format';
import { daysBetween, gridStart, weekGrid } from '../trainingDays';
import { bmi, buildMeals, HEALTHY_BMI, nutritionTargets } from './nutrition';
import type { CoachPlan, Goal, PlanExercise, Targets } from './types';

/**
 * What the coach suggests from what was logged. These are only suggestions: nothing here changes a
 * plan until acceptSuggestion or rejectSuggestion is called, and both return a new one.
 */

export type Logbook = {
  /** YYYY-MM-DD in Lisbon, like the other days here. */
  today: string;
  /** The valid sets of the finished workouts with each exercise, newest first. */
  sessions: Record<string, { startedAt: string; sets: { weightKg: number; reps: number }[] }[]>;
  /** Newest first. */
  weighIns: { date: string; kg: number }[];
  /** The days with a finished workout. */
  workoutDays: string[];
};

export type Suggestion = { why: string } & (
  | { kind: 'days'; days: number }
  | { kind: 'calories'; delta: number; kcal: number }
  /** Not enough weigh-ins: something to do, with nothing to accept. */
  | { kind: 'weigh_in' }
  | { kind: 'weight'; exerciseId: string; fromKg: number; toKg: number }
);
/** The ones with a yes or no. */
export type Answerable = Exclude<Suggestion, { kind: 'weigh_in' }>;
type Of<Kind extends Suggestion['kind']> = Extract<Suggestion, { kind: Kind }>;

const WORKOUTS_IN_A_ROW = 2;
const COMPOUND_STEP = 2.5;
/** Dumbbells and stacks under this go up 1 kg at a time, above it 2. */
const LIGHT_KG = 20;

/** What the weight should do, in % a week. */
const EXPECTED: Record<Goal, [min: number, max: number]> = {
  fat_loss: [-1, -0.5],
  muscle: [0.25, 0.5],
  strength: [-0.25, 0.25],
  maintain: [-0.25, 0.25],
};
/** The averages compared: this week against the week two weeks before. */
const TREND_WEEKS = 2;
const WEIGH_INS_A_WEEK = 2;
const SMALL_CHANGE = 100;
const BIG_CHANGE = 200;
/** Off by more than this many points, it is a big change. */
const FAR_OFF = 0.25;

const MIN_DAYS = 2;

export function suggestionsFor(plan: CoachPlan, log: Logbook): Suggestion[] {
  return [missedWorkouts(plan, log), bodyweight(plan, log), ...progression(plan, log)].filter((s) => s !== null);
}

/** Two whole weeks (Monday to Sunday) in a row with fewer days than the plan has. */
function missedWorkouts({ training, inputs }: CoachPlan, { today, workoutDays }: Logbook): Of<'days'> | null {
  const since = training.daysRejectedAt ?? training.since;
  if (inputs.days <= MIN_DAYS || toLisbonDate(since) > gridStart(today, 3)) return null;
  const [first, second] = weekGrid(today, workoutDays, 3).map((week) => week.filter((d) => d.state === 'done').length);
  if (first >= inputs.days || second >= inputs.days) return null;
  const days = Math.max(MIN_DAYS, first, second);
  return {
    kind: 'days',
    days,
    why: `Nas últimas duas semanas treinaste ${first} e ${second} dias, e o plano tem ${inputs.days}. Um plano de ${days} dias que cumpres dá mais resultado do que um de ${inputs.days} a meio.`,
  };
}

function bodyweight({ inputs, targets }: CoachPlan, { today, weighIns }: Logbook): Of<'calories' | 'weigh_in'> | null {
  if (!targets) return null;
  const age = daysBetween(toLisbonDate(targets.since), today);
  /** The average of the 7 days that ended `ago` days ago; null with too few weigh-ins. */
  const average = (ago: number) => {
    const week = weighIns.filter(({ date }) => { const d = daysBetween(date, today) - ago; return d >= 0 && d < 7; });
    return week.length < WEIGH_INS_A_WEEK ? null : week.reduce((sum, w) => sum + w.kg, 0) / week.length;
  };
  const now = average(0);
  const before = average(TREND_WEEKS * 7);
  if (age >= 7 && (now === null || (before === null && age >= TREND_WEEKS * 7))) {
    return { kind: 'weigh_in', why: 'Não tenho pesagens suficientes para saber se as calorias estão certas. Pesa-te pelo menos 2 vezes por semana, de manhã e em jejum.' };
  }
  if (age < TREND_WEEKS * 7 || now === null || before === null) return null;

  const underweight = bmi({ ...inputs, bodyweightKg: now }) < HEALTHY_BMI;
  const [min, max] = EXPECTED[underweight && inputs.goal === 'fat_loss' ? 'maintain' : inputs.goal];
  const rate = ((now - before) / before / TREND_WEEKS) * 100;
  const off = rate < min ? min - rate : rate > max ? max - rate : 0;
  const delta = Math.sign(off) * (Math.abs(off) > FAR_OFF ? BIG_CHANGE : SMALL_CHANGE);
  if (delta === 0 || (delta < 0 && underweight)) return null;
  const kcal = nutritionTargets({ ...inputs, kcalAdjust: inputs.kcalAdjust + delta })!.kcal;
  if (delta < 0 && kcal >= targets.kcal) return null; // already at the floor

  const percent = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatKg(Math.abs(Math.round(n * 100) / 100))}\u00a0%`;
  return {
    kind: 'calories',
    delta,
    kcal,
    why: `A tua média passou de ${formatKg(Math.round(before * 10) / 10)} para ${formatKg(Math.round(now * 10) / 10)} kg em duas semanas (${percent(rate)} por semana). Para o teu objetivo esperava entre ${percent(min)} e ${percent(max)}.`,
  };
}

/** Double progression: first the reps go up to the top, then the weight goes up. */
function progression({ training }: CoachPlan, { sessions }: Logbook): Of<'weight'>[] {
  const byId = new Map<string, PlanExercise>();
  for (const e of training.days.flatMap((d) => d.exercises)) {
    const known = byId.get(e.exerciseId);
    if (!known || e.targetSets < known.targetSets) byId.set(e.exerciseId, e);
  }
  return [...byId.values()].flatMap((e): Of<'weight'>[] => {
    const since = e.weightAt ?? training.since;
    const last = (sessions[e.exerciseId] ?? []).filter((s) => s.startedAt > since).slice(0, WORKOUTS_IN_A_ROW);
    if (last.length < WORKOUTS_IN_A_ROW) return [];
    const fromKg = Math.max(...last[0].sets.map((s) => s.weightKg));
    const step = e.compound ? COMPOUND_STEP : fromKg < LIGHT_KG ? 1 : 2;

    if (last.every((s) => s.sets.length >= e.targetSets && s.sets.every((x) => x.reps >= e.targetReps))) {
      const why = `Chegaste às ${e.targetReps} repetições em todas as séries nos últimos dois treinos. Está na altura de subir.`;
      return [{ kind: 'weight', exerciseId: e.exerciseId, fromKg, toKg: fromKg + step, why }];
    }
    if (last.every((s) => s.sets.some((x) => x.reps < e.repsMin))) {
      const all = last.every((s) => s.sets.every((x) => x.reps < e.repsMin));
      // Every set: as close to 10 % less as the plates allow. Some set: to 5 %. Always at least one step.
      const steps = all ? Math.max(1, Math.floor(fromKg / (10 * step))) : Math.ceil(fromKg / (20 * step));
      const toKg = fromKg - steps * step;
      if (toKg <= 0) return [];
      const why = `Nos últimos dois treinos ficaste abaixo das ${e.repsMin} repetições ${all ? 'em todas as séries' : 'em alguma série'}. Com menos peso voltas a progredir.`;
      return [{ kind: 'weight', exerciseId: e.exerciseId, fromKg, toKg, why }];
    }
    return [];
  });
}

function withWeight(plan: CoachPlan, exerciseId: string, weightKg: number, now: string): CoachPlan {
  const days = plan.training.days.map((day) => ({
    ...day,
    exercises: day.exercises.map((e) => (e.exerciseId === exerciseId ? { ...e, weightKg, weightAt: now } : e)),
  }));
  return { ...plan, training: { ...plan.training, days } };
}

/** The plan with the suggestion in it. Fewer days is a new plan, so it is made elsewhere (coach.ts). */
export function acceptSuggestion(plan: CoachPlan, suggestion: Of<'weight' | 'calories'>, now: string): CoachPlan {
  if (suggestion.kind === 'weight') return withWeight(plan, suggestion.exerciseId, suggestion.toKg, now);
  const inputs = { ...plan.inputs, kcalAdjust: plan.inputs.kcalAdjust + suggestion.delta };
  const targets: Targets = { ...nutritionTargets(inputs)!, since: now };
  return { ...plan, inputs, targets, nutrition: buildMeals(inputs, targets) };
}

/** The plan as it was, remembering the answer so the same thing is not asked again right away. */
export function rejectSuggestion(plan: CoachPlan, suggestion: Answerable, now: string): CoachPlan {
  if (suggestion.kind === 'weight') return withWeight(plan, suggestion.exerciseId, suggestion.fromKg, now);
  if (suggestion.kind === 'days') return { ...plan, training: { ...plan.training, daysRejectedAt: now } };
  return { ...plan, targets: plan.targets && { ...plan.targets, since: now } };
}
