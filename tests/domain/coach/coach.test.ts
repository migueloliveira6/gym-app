import exercises from '../../../assets/exercises.json';
import type { Db } from '@/db/Db';
import { setBodyweight } from '@/db/repos/bodyweight';
import { latestCoachPlan, listCoachPlans } from '@/db/repos/coachPlans';
import { archiveExercise, seedExercises } from '@/db/repos/exercises';
import { createRoutine, getRoutine, listRoutines } from '@/db/repos/routines';
import { setSetting } from '@/db/repos/settings';
import type { Answerable } from '@/domain/coach/adapt';
import { answerSuggestion, coachFacts, coachSets, createPlan, createRoutines, ENGINE_VERSION, varyExercises, weekSuggestions } from '@/domain/coach/coach';
import { startingWeight } from '@/domain/coach/training';
import type { CoachAnswers } from '@/domain/coach/types';
import { RANKED_NAMES } from '@/domain/standards';

import { INPUTS } from '../../helpers/coachPlan';
import { BENCH, logWorkout, SQUAT } from '../../helpers/fixtures';
import { createMemoryDb } from '../../helpers/memoryDb';

const { sex: _sex, bodyweightKg: _kg, kcalAdjust: _kcal, ...ANSWERS } = INPUTS;
const answers = (patch: Partial<CoachAnswers> = {}): CoachAnswers => ({ ...ANSWERS, ...patch });
const NOW = '2026-06-22T09:00:00.000Z'; // a Monday
const at = (days: number) => new Date(Date.parse(NOW) + days * 86_400_000).toISOString();

let db: Db;
beforeEach(async () => {
  db = await createMemoryDb();
  await seedExercises(db, exercises);
  await setSetting(db, 'sex', 'male');
  await setBodyweight(db, '2026-06-20', 80);
});

describe('what the app already knows', () => {
  test('a new person: nothing but the body', async () => {
    expect(await coachFacts(db, NOW)).toEqual({
      sex: 'male', bodyweightKg: 80, workoutsPerWeek: 0, experience: null, last: null,
      lifts: Object.values(RANKED_NAMES).map((name) => ({ name, e1rm: null })),
    });
  });

  test('current lifts, workouts a week and the experience they suggest', async () => {
    await logWorkout(db, at(-200), [[SQUAT, [[200, 1]]]]); // too long ago to be the current strength
    for (const day of [-26, -20, -15, -12, -8, -3, -1]) await logWorkout(db, at(day), [[BENCH, [[100, 1]]]]);
    const facts = await coachFacts(db, NOW);
    expect(facts.lifts.map((l) => l.e1rm)).toEqual([100, null, null, null, null]);
    expect(facts.workoutsPerWeek).toBe(1.75);
    expect(facts.experience).toBe('advanced');
  });

  test('the last answers come from the last plan', async () => {
    await createPlan(db, answers({ days: 3, excludedFoods: ['atum'] }), NOW);
    expect((await coachFacts(db, NOW)).last).toMatchObject({ days: 3, excludedFoods: ['atum'] });
  });
});

describe('making a plan', () => {
  test('is saved with the answers, the body read from the app and the engine version', async () => {
    const plan = await createPlan(db, answers(), NOW);
    expect(plan).toMatchObject({ createdAt: NOW, engineVersion: ENGINE_VERSION, inputs: { ...INPUTS }, training: { since: NOW, routineIds: [] } });
    expect(plan.training.days).toHaveLength(4);
    expect(plan.nutrition.meals).toHaveLength(4);
    expect(plan.targets).toMatchObject({ proteinG: 144, since: NOW });
    expect(await latestCoachPlan(db)).toEqual(plan);
  });

  test('without the sex or the bodyweight there is no plan', async () => {
    const empty = await createMemoryDb();
    await seedExercises(empty, exercises);
    await expect(createPlan(empty, answers(), NOW)).rejects.toThrow('missing_body');
    expect(await listCoachPlans(empty)).toEqual([]);
  });

  test('under 18: training, but no targets and no meals', async () => {
    const plan = await createPlan(db, answers({ age: 16 }), NOW);
    expect(plan.targets).toBeNull();
    expect(plan.nutrition.meals).toEqual([]);
    expect(plan.training.days).toHaveLength(4);
    expect(await latestCoachPlan(db)).toEqual(plan);
  });

  test('weights come from the exercise, else from its main lift, else there are none', async () => {
    await logWorkout(db, at(-5), [[BENCH, [[100, 1]]]]);
    const all = (await createPlan(db, answers(), NOW)).training.days.flatMap((d) => d.exercises);
    const weightOf = (id: string) => all.find((e) => e.exerciseId === id)?.weightKg;
    expect(weightOf(BENCH)).toBe(startingWeight(100, 10));
    const incline = weightOf('Incline_Dumbbell_Press')!;
    expect(incline).toBeGreaterThan(0);
    expect(incline).toBeLessThan(weightOf(BENCH)!);
    expect(weightOf(SQUAT)).toBeNull();
  });

  test('an archived exercise is never chosen', async () => {
    await archiveExercise(db, SQUAT);
    const plan = await createPlan(db, answers(), NOW);
    expect(JSON.stringify(plan.training)).not.toContain(`"${SQUAT}"`);
  });

  test('a new plan keeps what the scale taught, and the date when the calories hardly change', async () => {
    const first = await createPlan(db, answers(), NOW);
    const tuned = await answerSuggestion(db, first, { kind: 'calories', delta: 200, kcal: 0, why: '' }, true, at(1));
    const same = await createPlan(db, answers({ minutes: 45 }), at(5));
    expect(same.inputs.kcalAdjust).toBe(200);
    expect(same.targets).toEqual(tuned.targets);
    const other = await createPlan(db, answers({ goal: 'fat_loss' }), at(6));
    expect(other.targets!.since).toBe(at(6));
  });
});

test('"Variar exercícios" changes the exercises of the same plan and lets go of its routines', async () => {
  const plan = await createRoutines(db, await createPlan(db, answers(), NOW));
  const varied = await varyExercises(db, plan, at(1));
  expect(varied).toMatchObject({ id: plan.id, targets: plan.targets, training: { variant: 1, since: at(1), routineIds: [] } });
  expect(varied.training.days[0].exercises[0].exerciseId).not.toBe(plan.training.days[0].exercises[0].exerciseId);
  expect(await listCoachPlans(db)).toEqual([varied]);
  expect(await listRoutines(db)).toHaveLength(4);
});

test('the routines: one a day, with the plan in them, next to the ones that were there', async () => {
  const mine = await createRoutine(db, { name: 'A minha', items: [{ exerciseId: BENCH, targetSets: 3, targetReps: 5, restSeconds: 90 }] });
  const plan = await createRoutines(db, await createPlan(db, answers(), NOW));
  const routines = await listRoutines(db);
  expect(routines.map((r) => r.name)).toEqual([
    'A minha', 'Treinador: Dia A · Superior', 'Treinador: Dia B · Inferior', 'Treinador: Dia C · Superior', 'Treinador: Dia D · Inferior',
  ]);
  expect(routines.map((r) => r.id)).toEqual([mine, ...plan.training.routineIds]);
  const first = await getRoutine(db, plan.training.routineIds[0]);
  expect(first!.items.map(({ exerciseId, targetSets, targetReps, restSeconds }) => ({ exerciseId, targetSets, targetReps, restSeconds }))).toEqual(
    plan.training.days[0].exercises.map(({ exerciseId, targetSets, targetReps, restSeconds }) => ({ exerciseId, targetSets, targetReps, restSeconds })),
  );
  expect(await latestCoachPlan(db)).toEqual(plan);
});

test('another set of routines gets a number, so no two days have the same name', async () => {
  const plan = await createPlan(db, answers(), NOW);
  for (let i = 0; i < 3; i++) await createRoutines(db, plan);
  const names = (await listRoutines(db)).map((r) => r.name);
  expect(names.filter((n) => n.includes('Dia A')).sort()).toEqual(['Treinador 2: Dia A · Superior', 'Treinador 3: Dia A · Superior', 'Treinador: Dia A · Superior']);
  expect(new Set(names).size).toBe(12);
});

describe('the week', () => {
  const benched = (day: number, kg: number, reps: number) => logWorkout(db, at(day), [[BENCH, [[40, 12, { warmup: true }], [kg, reps], [kg, reps], [kg, reps]]]]);

  test('reads the workouts done after the plan, warm-ups left out, and nothing changes until accepted', async () => {
    await benched(-3, 60, 10);
    const plan = await createPlan(db, answers(), NOW);
    await benched(1, 60, 10);
    expect(await weekSuggestions(db, plan, at(2))).toEqual([]);
    await benched(3, 60, 10);
    const [suggestion] = await weekSuggestions(db, plan, at(4));
    expect(suggestion).toMatchObject({ kind: 'weight', exerciseId: BENCH, fromKg: 60, toKg: 62.5 });
    expect(await latestCoachPlan(db)).toEqual(plan);

    const accepted = await answerSuggestion(db, plan, suggestion as Answerable, true, at(4));
    expect(await latestCoachPlan(db)).toEqual(accepted);
    expect(await weekSuggestions(db, accepted, at(4))).toEqual([]);
  });

  test('rejecting is remembered in the plan', async () => {
    const plan = await createPlan(db, answers(), NOW);
    const rejected = await answerSuggestion(db, plan, { kind: 'days', days: 3, why: '' }, false, at(20));
    expect(rejected.training.daysRejectedAt).toBe(at(20));
    expect(await listCoachPlans(db)).toEqual([rejected]);
  });

  test('accepting fewer days makes a new plan and keeps the old one', async () => {
    const plan = await createPlan(db, answers(), NOW);
    const [suggestion] = await weekSuggestions(db, plan, at(21));
    expect(suggestion).toMatchObject({ kind: 'days', days: 2 });
    const fewer = await answerSuggestion(db, plan, suggestion as Answerable, true, at(21));
    expect(fewer.training.days).toHaveLength(2);
    expect((await listCoachPlans(db)).map((p) => p.id)).toEqual([fewer.id, plan.id]);
  });
});

describe('the weights in the workout', () => {
  test('only in the routines of the plan, and only until the exercise is done again', async () => {
    await logWorkout(db, at(-5), [[BENCH, [[100, 1]]]]);
    const plan = await createRoutines(db, await createPlan(db, answers(), NOW));
    const [dayA, dayB] = plan.training.routineIds;
    const sets = plan.training.days[0].exercises.find((e) => e.exerciseId === BENCH)!.targetSets;
    const suggested = (kg: number) => Array(sets).fill({ weightKg: kg, reps: 10 });

    expect((await coachSets(db, dayA))[BENCH]).toEqual(suggested(startingWeight(100, 10)));
    expect((await coachSets(db, dayB))[BENCH]).toBeUndefined();
    expect(await coachSets(db, null)).toEqual({});

    await logWorkout(db, at(1), [[BENCH, [[75, 10]]]]);
    expect((await coachSets(db, dayA))[BENCH]).toBeUndefined();
    await answerSuggestion(db, plan, { kind: 'weight', exerciseId: BENCH, fromKg: 75, toKg: 77.5, why: '' }, true, at(2));
    expect((await coachSets(db, dayA))[BENCH]).toEqual(suggested(77.5));
  });

  test('nothing to suggest without a plan or without a weight', async () => {
    expect(await coachSets(db, 'any')).toEqual({});
    const plan = await createRoutines(db, await createPlan(db, answers(), NOW));
    expect(await coachSets(db, plan.training.routineIds[0])).toEqual({});
  });
});
