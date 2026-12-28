import { acceptSuggestion, rejectSuggestion, suggestionsFor, type Logbook, type Suggestion } from '@/domain/coach/adapt';
import type { CoachPlan, Goal } from '@/domain/coach/types';

import { INPUTS, samplePlan } from '../../helpers/coachPlan';
import { BENCH, FLYES } from '../../helpers/fixtures';

const TODAY = '2026-06-22'; // a Monday, 3 weeks after the sample plan
const NOW = `${TODAY}T09:00:00.000Z`;

/** Everything done as planned, so only what a test changes can bring a suggestion. */
const log = (patch: Partial<Logbook> = {}): Logbook => ({
  today: TODAY,
  sessions: {},
  weighIns: weighIns(80, 80),
  workoutDays: ['08', '09', '11', '12', '15', '16', '18', '19'].map((d) => `2026-06-${d}`),
  ...patch,
});
/** Three weigh-ins this week around `now` and three two weeks before around `before`, newest first. */
function weighIns(before: number, now: number): Logbook['weighIns'] {
  const around = (days: string[], kg: number) => days.map((date, i) => ({ date, kg: kg + [0.4, -0.6, 0.2][i] }));
  return [...around(['2026-06-22', '2026-06-20', '2026-06-18'], now), ...around(['2026-06-08', '2026-06-06', '2026-06-04'], before)];
}
const session = (day: string, weightKg: number, reps: number[]) => ({ startedAt: `2026-06-${day}T18:00:00.000Z`, sets: reps.map((r) => ({ weightKg, reps: r })) });
const maintain = (patch: Partial<CoachPlan> = {}) => samplePlan({ inputs: { ...INPUTS, goal: 'maintain' }, ...patch });
const only = (plan: CoachPlan, l: Logbook) => {
  const all = suggestionsFor(plan, l);
  expect(all).toHaveLength(1);
  return all[0];
};

test('all as planned: nothing to suggest', () => {
  expect(suggestionsFor(maintain(), log())).toEqual([]);
});

// In the sample plan: bench 3 × 6–10 (compound) and flyes 2 × 10–12 (isolation).
describe('double progression', () => {
  const bench = (...sessions: Logbook['sessions'][string]) => log({ sessions: { [BENCH]: sessions } });

  test('every set at the top of the reps in 2 workouts in a row: 2.5 kg more on a compound', () => {
    const s = only(maintain(), bench(session('18', 60, [10, 10, 11]), session('11', 60, [10, 10, 10])));
    expect(s).toMatchObject({ kind: 'weight', exerciseId: BENCH, fromKg: 60, toKg: 62.5 });
    expect(s.why).toMatch(/10 repetições/);
  });

  test.each([
    [10, 11],
    [22, 24],
  ])('isolation at %i kg: goes to %i kg', (fromKg, toKg) => {
    const l = log({ sessions: { [FLYES]: [session('18', fromKg, [12, 12]), session('11', fromKg, [12, 13])] } });
    expect(only(maintain(), l)).toMatchObject({ exerciseId: FLYES, fromKg, toKg });
  });

  test.each([
    ['only one workout', [session('18', 60, [10, 10, 10])]],
    ['one set short of the top', [session('18', 60, [10, 10, 9]), session('11', 60, [10, 10, 10])]],
    ['fewer sets than planned', [session('18', 60, [10, 10]), session('11', 60, [10, 10, 10])]],
    ['the second workout was before the plan', [session('18', 60, [10, 10, 10]), { ...session('18', 60, [10, 10, 10]), startedAt: '2026-05-28T18:00:00.000Z' }]],
    ['in the middle of the reps', [session('18', 60, [8, 7, 6]), session('11', 60, [8, 8, 7])]],
    ['missed the minimum only once', [session('18', 60, [8, 6, 5]), session('11', 60, [8, 8, 7])]],
  ])('%s: nothing', (_, sessions) => {
    expect(suggestionsFor(maintain(), bench(...sessions))).toEqual([]);
  });

  test('some set under the minimum in 2 workouts in a row: about 5 % less', () => {
    expect(only(maintain(), bench(session('18', 80, [7, 6, 5]), session('11', 80, [6, 6, 4])))).toMatchObject({ fromKg: 80, toKg: 75 });
  });

  test('every set under the minimum in 2 workouts in a row: about 10 % less', () => {
    expect(only(maintain(), bench(session('18', 100, [5, 4, 4]), session('11', 100, [5, 5, 4])))).toMatchObject({ fromKg: 100, toKg: 90 });
  });

  test.each([
    ['every set', [5, 4, 4]],
    ['some set', [7, 6, 5]],
  ])('%s under the minimum: never more than 10 %% less, nor less than 5 %%, when the plates allow it', (_, reps) => {
    for (let kg = 25; kg <= 200; kg += 2.5) {
      const { toKg } = only(maintain(), bench(session('18', kg, reps), session('11', kg, reps))) as Extract<Suggestion, { kind: 'weight' }>;
      const cut = Math.round((1 - toKg / kg) * 1000) / 10;
      expect([kg, toKg, cut >= 5 && cut <= 10]).toEqual([kg, toKg, true]);
    }
  });

  test('a small weight goes down one step, and never to nothing', () => {
    const flyes = (kg: number) => log({ sessions: { [FLYES]: [session('18', kg, [8, 8]), session('11', kg, [8, 7])] } });
    expect(only(maintain(), flyes(5))).toMatchObject({ fromKg: 5, toKg: 4 });
    expect(suggestionsFor(maintain(), flyes(1))).toEqual([]);
  });

  test('accepting writes the new weight in the plan; rejecting keeps the current one; both stop asking', () => {
    const plan = maintain();
    const l = bench(session('18', 65, [10, 10, 10]), session('11', 65, [10, 10, 10]));
    const s = only(plan, l) as Extract<Suggestion, { kind: 'weight' }>;
    const accepted = acceptSuggestion(plan, s, NOW);
    const rejected = rejectSuggestion(plan, s, NOW);
    expect(accepted.training.days[0].exercises[0]).toMatchObject({ weightKg: 67.5, weightAt: NOW });
    expect(rejected.training.days[0].exercises[0]).toMatchObject({ weightKg: 65, weightAt: NOW });
    expect(accepted.training.days[0].exercises[1]).toEqual(plan.training.days[0].exercises[1]);
    expect(suggestionsFor(accepted, l)).toEqual([]);
    expect(suggestionsFor(rejected, l)).toEqual([]);
  });
});

describe('bodyweight trend', () => {
  const plan = (goal: Goal, patch: Partial<CoachPlan> = {}) => samplePlan({ inputs: { ...INPUTS, goal }, ...patch });
  const change = (goal: Goal, before: number, now: number) => {
    const all = suggestionsFor(plan(goal), log({ weighIns: weighIns(before, now) }));
    return all.map((s) => (s.kind === 'calories' ? s.delta : s.kind));
  };

  test.each<[Goal, number, number, number[]]>([
    // % a week = half the difference between the two averages
    ['fat_loss', 80, 78.8, []], // −0.75 %
    ['fat_loss', 80, 79.5, [-100]], // −0.31 %
    ['fat_loss', 80, 80, [-200]], // 0
    ['fat_loss', 80, 77.8, [200]], // −1.4 %: too fast
    ['muscle', 80, 80.6, []], // +0.38 %
    ['muscle', 80, 80.2, [100]], // +0.13 %
    ['muscle', 80, 79.5, [200]], // losing
    ['muscle', 80, 81.6, [-200]], // +1 %
    ['maintain', 80, 80.3, []],
    ['maintain', 80, 79.4, [100]], // −0.38 %
    ['strength', 80, 81.5, [-200]], // +0.94 %
  ])('%s, from %d to %d kg in two weeks', (goal, before, now, expected) => {
    expect(change(goal, before, now)).toEqual(expected);
  });

  test('it is the average that counts, not the last weigh-in', () => {
    const weights = weighIns(80, 80);
    weights[0] = { ...weights[0], kg: 81.2 }; // the heavy dinner of the day before
    expect(suggestionsFor(plan('maintain'), log({ weighIns: weights }))).toEqual([]);
  });

  test.each([
    ['no weigh-ins', []],
    ['one this week', weighIns(80, 80).slice(2)],
    ['none two weeks ago', weighIns(80, 80).slice(0, 3)],
  ])('%s: asks to be weighed instead of guessing', (_, weights) => {
    const s = only(plan('fat_loss'), log({ weighIns: weights }));
    expect(s.kind).toBe('weigh_in');
    expect(s.why).toMatch(/pesa-te/i);
  });

  test('new calories get two weeks before they are judged, and the first week asks for nothing', () => {
    const since = (day: string) => plan('fat_loss', { targets: { ...samplePlan().targets!, since: `2026-06-${day}T10:00:00.000Z` } });
    expect(suggestionsFor(since('10'), log())).toEqual([]);
    expect(suggestionsFor(since('18'), log({ weighIns: [] }))).toEqual([]);
  });

  test('without a nutrition plan (under 18) the weight is left alone', () => {
    expect(suggestionsFor(plan('fat_loss', { targets: null }), log({ weighIns: [] }))).toEqual([]);
  });

  test('never asks for less than the floor', () => {
    const inputs = { ...INPUTS, sex: 'female', bodyweightKg: 50, heightCm: 155, age: 60, activity: 'sedentary', days: 2, goal: 'fat_loss' } as const;
    const atFloor = samplePlan({ inputs, targets: { kcal: 1200, proteinG: 100, fatG: 33, carbsG: 125, since: samplePlan().createdAt } });
    expect(suggestionsFor(atFloor, log({ weighIns: weighIns(50, 50) }))).toEqual([]);
  });

  test('someone underweight is never told to eat less', () => {
    const thin = plan('fat_loss', { inputs: { ...INPUTS, goal: 'fat_loss', bodyweightKg: 55 } });
    expect(suggestionsFor(thin, log({ weighIns: weighIns(55, 56) }))).toEqual([]);
  });

  test('accepting changes the targets and the meals; rejecting changes neither; both wait two weeks more', () => {
    const before = plan('muscle');
    const l = log({ weighIns: weighIns(80, 80) });
    const s = only(before, l) as Extract<Suggestion, { kind: 'calories' }>;
    expect(s).toMatchObject({ delta: 100 });
    const accepted = acceptSuggestion(before, s, NOW);
    expect(accepted.inputs.kcalAdjust).toBe(100);
    expect(accepted.targets).toMatchObject({ kcal: s.kcal, since: NOW });
    expect(accepted.nutrition.meals).toHaveLength(4);
    expect(accepted.training).toEqual(before.training);
    const rejected = rejectSuggestion(before, s, NOW);
    expect(rejected).toEqual({ ...before, targets: { ...before.targets, since: NOW } });
    expect(suggestionsFor(accepted, l)).toEqual([]);
    expect(suggestionsFor(rejected, l)).toEqual([]);
  });
});

describe('missed workouts', () => {
  const days = (...d: string[]) => log({ workoutDays: d.map((x) => `2026-06-${x}`) });

  test('fewer than planned 2 weeks in a row: a plan with the days that were done', () => {
    const s = only(maintain(), days('08', '10', '16', '18', '20')); // 2, then 3, of 4
    expect(s).toMatchObject({ kind: 'days', days: 3 });
    expect(s.why).toMatch(/2.*3|3.*2/);
  });

  test('never fewer than 2 days, and a plan of 2 has nowhere to go', () => {
    expect(only(maintain(), days())).toMatchObject({ kind: 'days', days: 2 });
    expect(suggestionsFor(maintain({ inputs: { ...INPUTS, goal: 'maintain', days: 2 } }), days())).toEqual([]);
  });

  test('one bad week, or a week still going, is not enough', () => {
    expect(suggestionsFor(maintain(), days('08', '09', '11', '12', '16'))).toEqual([]);
    // Sunday: the week that is not over yet does not count.
    expect(suggestionsFor(maintain(), { ...days('02', '03', '05', '06', '08'), today: '2026-06-14', weighIns: [] })).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ kind: 'days' })]),
    );
  });

  test('a plan made in the middle of those weeks is not judged by them', () => {
    const recent = maintain();
    recent.training.since = '2026-06-10T10:00:00.000Z';
    expect(suggestionsFor(recent, days())).toEqual([]);
  });

  test('turned down, it waits for two new weeks', () => {
    const plan = maintain();
    const s = only(plan, days()) as Extract<Suggestion, { kind: 'days' }>;
    const rejected = rejectSuggestion(plan, s, NOW);
    expect(rejected.training).toEqual({ ...plan.training, daysRejectedAt: NOW });
    expect(suggestionsFor(rejected, days())).toEqual([]);
  });
});

test('suggesting changes nothing by itself', () => {
  const plan = samplePlan();
  const copy = structuredClone(plan);
  const l = log({ sessions: { [BENCH]: [session('18', 60, [10, 10, 10]), session('11', 60, [10, 10, 10])] }, workoutDays: [] });
  const all = suggestionsFor(plan, l);
  expect(all.map((s) => s.kind)).toEqual(['days', 'calories', 'weight']);
  all.forEach((s) => {
    if (s.kind === 'weight' || s.kind === 'calories') acceptSuggestion(plan, s, NOW);
    if (s.kind !== 'weigh_in') rejectSuggestion(plan, s, NOW);
  });
  expect(plan).toEqual(copy);
});
