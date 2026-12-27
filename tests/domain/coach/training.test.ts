import source from '../../../assets/exercises.json';
import { SLOTS, WEEKS } from '@/domain/coach/slots';
import { buildTraining, sessionMinutes, startingWeight } from '@/domain/coach/training';
import type { CoachInputs, CoachMuscle, Experience, Goal, PlanDay, PlanExercise, Zone } from '@/domain/coach/types';

import { INPUTS } from '../../helpers/coachPlan';

const exercises = new Map(source.map((e) => [e.id, e]));
const candidates = Object.values(SLOTS).flatMap((s) => s.candidates);
const build = (patch: Partial<CoachInputs> = {}, strength: Record<string, number> = {}, opts = {}) =>
  buildTraining({ ...INPUTS, minutes: 90, ...patch }, strength, opts);
const ids = (days: PlanDay[]) => days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
const daysWith = (days: PlanDay[], muscle: CoachMuscle) => days.filter((d) => d.exercises.some((e) => e.muscle === muscle)).length;

/** Sets a week for a muscle; the ones where it only helps count as half. */
function weeklySets(days: PlanDay[], muscle: CoachMuscle): number {
  const share = (e: PlanExercise) => {
    const slot = Object.values(SLOTS).find((s) => s.muscle === e.muscle && s.candidates.some((c) => c.id === e.exerciseId))!;
    return slot.muscle === muscle ? 1 : slot.helps.includes(muscle) ? 0.5 : 0;
  };
  return days.flatMap((d) => d.exercises).reduce((sum, e) => sum + e.targetSets * share(e), 0);
}

const DAYS = [2, 3, 4, 5, 6];
const EXPERIENCES: Experience[] = ['beginner', 'intermediate', 'advanced'];
const GOALS: Goal[] = ['muscle', 'fat_loss', 'strength', 'maintain'];
const MAIN: CoachMuscle[] = ['chest', 'back', 'shoulders', 'quadriceps', 'hamstrings'];
const LIMITS: Record<Experience, [number, number]> = { beginner: [8, 10], intermediate: [10, 16], advanced: [14, 20] };

describe('the slots', () => {
  test('every candidate exists in assets/exercises.json', () => {
    expect(candidates.filter((c) => !exercises.has(c.id)).map((c) => c.id)).toEqual([]);
  });

  test('every candidate works the muscle of its slot', () => {
    const names = (m: CoachMuscle) => (m === 'back' ? ['lats', 'middle back'] : [m]);
    const wrong = Object.values(SLOTS).flatMap((slot) =>
      slot.candidates.filter(({ id }) => {
        const e = exercises.get(id)!;
        return !names(slot.muscle).some((m) => [e.muscleGroup, ...e.secondaryMuscles].includes(m));
      }),
    );
    expect(wrong).toEqual([]);
  });
});

describe('the week', () => {
  test.each([
    [2, ['Corpo inteiro', 'Corpo inteiro']],
    [3, ['Corpo inteiro', 'Corpo inteiro', 'Corpo inteiro']],
    [4, ['Superior', 'Inferior', 'Superior', 'Inferior']],
    [5, ['Superior', 'Inferior', 'Empurrar', 'Puxar', 'Pernas']],
    [6, ['Empurrar', 'Puxar', 'Pernas', 'Empurrar', 'Puxar', 'Pernas']],
  ])('%i days', (days, names) => {
    const plan = build({ days });
    expect(plan.days.map((d) => d.name)).toEqual(names.map((n, i) => `Dia ${'ABCDEF'[i]} · ${n}`));
    expect(WEEKS[days]).toHaveLength(days);
  });

  test('every main muscle is trained at least twice, whatever the days, experience and goal', () => {
    for (const days of DAYS)
      for (const experience of EXPERIENCES)
        for (const goal of GOALS)
          for (const muscle of MAIN) {
            const times = daysWith(build({ days, experience, goal }).days, muscle);
            expect([days, experience, goal, muscle, times >= 2]).toEqual([days, experience, goal, muscle, true]);
          }
  });

  test('compound exercises come before the isolation ones', () => {
    for (const days of DAYS) {
      for (const day of build({ days }).days) {
        const compound = day.exercises.map((e) => e.compound);
        expect(compound).toEqual([...compound].sort((a, b) => Number(b) - Number(a)));
      }
    }
  });

  test('no exercise appears twice in a day', () => {
    for (const gear of ['gym', 'dumbbells', 'bodyweight'] as const)
      for (const days of DAYS)
        for (const day of build({ gear, days, experience: 'advanced' }).days) expect(new Set(ids([day])).size).toBe(day.exercises.length);
  });
});

describe('weekly sets', () => {
  test.each(EXPERIENCES)('%s: within the limits for every muscle when there is time', (experience) => {
    const [min, max] = LIMITS[experience];
    for (const goal of ['muscle', 'fat_loss', 'maintain'] as const) {
      const { days } = build({ experience, goal, days: 6 });
      for (const muscle of [...MAIN, 'glutes', 'biceps', 'triceps'] as CoachMuscle[]) {
        const sets = weeklySets(days, muscle);
        expect([goal, muscle, sets, sets >= min && sets <= max]).toEqual([goal, muscle, sets, true]);
      }
    }
  });

  test.each(EXPERIENCES)('%s: a priority muscle gets 2 to 4 sets more', (experience) => {
    for (const muscle of ['chest', 'biceps', 'glutes', 'shoulders'] as const) {
      const base = { experience, days: 6 };
      const extra = weeklySets(build({ ...base, priorities: [muscle] }).days, muscle) - weeklySets(build(base).days, muscle);
      expect([muscle, extra >= 2 && extra <= 4, extra]).toEqual([muscle, true, extra]);
    }
  });

  test('an extra exercise for a priority muscle says so', () => {
    const plan = build({ priorities: ['chest'] });
    expect(plan.days.flatMap((d) => d.exercises.map((e) => e.why)).join('\n')).toMatch(/2\.º exercício de peito, uma das tuas prioridades\./);
  });

  test('the sets are cut to fit the minutes, and the plan says so', () => {
    for (const days of DAYS) {
      for (const goal of GOALS) {
        for (const minutes of [30, 45, 60, 75, 90]) {
          const plan = build({ days, goal, minutes, experience: 'advanced' });
          for (const day of plan.days) {
            expect(sessionMinutes(day.exercises)).toBeLessThanOrEqual(minutes);
            expect(day.exercises.length).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
    const total = (minutes: number) => build({ minutes }).days.flatMap((d) => d.exercises).reduce((sum, e) => sum + e.targetSets, 0);
    expect(total(30)).toBeLessThan(total(60));
    expect(build({ minutes: 30 }).notes.join()).toMatch(/Para caber em 30 minutos/);
    expect(build({ minutes: 90 }).notes).toEqual([]);
  });

  test('with little time the big movements stay and a priority is never the one left out', () => {
    const plan = build({ minutes: 30, days: 3, priorities: ['biceps'] });
    expect(daysWith(plan.days, 'quadriceps')).toBeGreaterThanOrEqual(2);
    expect(daysWith(plan.days, 'biceps')).toBeGreaterThanOrEqual(2);
    expect(daysWith(plan.days, 'calves')).toBe(0);
  });
});

describe('reps and rest', () => {
  test.each([
    ['strength', [3, 6, 180], [8, 12, 90]],
    ['muscle', [6, 10, 120], [10, 12, 90]],
    ['fat_loss', [8, 12, 90], [12, 15, 60]],
    ['maintain', [8, 12, 90], [12, 15, 60]],
  ] as const)('%s', (goal, compound, isolation) => {
    const loaded = build({ goal }).days.flatMap((d) => d.exercises).filter((e) => exercises.get(e.exerciseId)!.equipment !== 'body only');
    for (const e of loaded) expect([e.repsMin, e.targetReps, e.restSeconds]).toEqual(e.compound ? compound : isolation);
  });

  test('without weights the reps go up instead: no 3-rep squats', () => {
    const squat = build({ goal: 'strength', gear: 'bodyweight' }).days.flatMap((d) => d.exercises).find((e) => e.exerciseId === 'Bodyweight_Squat');
    expect([squat?.repsMin, squat?.targetReps]).toEqual([15, 25]);
  });
});

describe('choosing the exercises', () => {
  test('with only bodyweight, every exercise is "body only"', () => {
    for (const days of DAYS)
      for (const variant of [0, 1, 2])
        for (const id of ids(build({ gear: 'bodyweight', days }, {}, { variant }).days)) expect(exercises.get(id)!.equipment).toBe('body only');
  });

  test('with dumbbells at home there are no machines, bars or benches', () => {
    for (const variant of [0, 1, 2])
      for (const id of ids(build({ gear: 'dumbbells' }, {}, { variant }).days)) {
        expect(['dumbbell', 'body only']).toContain(exercises.get(id)!.equipment);
        expect(id).not.toMatch(/Bench_Press|Pullups|Chin-Up/);
      }
  });

  test('an exercise that loads a zone to avoid never appears', () => {
    const loads = new Map(candidates.map((c) => [c.id, c.loads]));
    for (const zone of ['shoulders', 'lower_back', 'knees', 'wrists'] as Zone[])
      for (const gear of ['gym', 'dumbbells', 'bodyweight'] as const)
        for (const variant of [0, 1, 2, 3])
          for (const id of ids(build({ avoid: [zone], gear, days: 5 }, {}, { variant }).days)) expect([zone, id, loads.get(id)!.includes(zone)]).toEqual([zone, id, false]);
  });

  test('says which muscles were left without exercises, and why another exercise was chosen', () => {
    const knees = build({ avoid: ['knees'] });
    expect(knees.notes.join()).toMatch(/Sem exercícios para quadríceps/);
    const back = build({ avoid: ['lower_back'] });
    expect(back.days[1].exercises[0]).toMatchObject({ exerciseId: 'Leg_Press', why: expect.stringMatching(/Poupa a lombar\.$/) });
  });

  test('the same answers always give the same plan', () => {
    expect(build({ days: 5, priorities: ['back'] })).toEqual(build({ days: 5, priorities: ['back'] }));
  });

  test('"Variar exercícios" moves each slot to its next candidate, with the same sets', () => {
    const [first, second] = [build(), build({}, {}, { variant: 1 })];
    expect(first.days[0].exercises[0].exerciseId).toBe('Barbell_Bench_Press_-_Medium_Grip');
    expect(second.days[0].exercises[0].exerciseId).toBe('Dumbbell_Bench_Press');
    expect(second.variant).toBe(1);
    expect(second.days.map((d) => d.exercises.map((e) => e.targetSets))).toEqual(first.days.map((d) => d.exercises.map((e) => e.targetSets)));
  });

  test('an archived exercise is not used', () => {
    expect(ids(build({}, {}, { unavailable: ['Barbell_Squat'] }).days)).not.toContain('Barbell_Squat');
  });
});

describe('starting weights', () => {
  test('a percentage of the e1RM for the top of the range with 2 reps left, to the nearest 2.5 kg', () => {
    expect(startingWeight(100, 10)).toBe(72.5); // 100 / (1 + 12/30) = 71.4
    expect(startingWeight(100, 6)).toBe(80); // 100 / (1 + 8/30) = 78.9
    expect(startingWeight(3, 15)).toBe(2.5); // never zero
  });

  test('only the exercises with a known strength get one', () => {
    const plan = build({}, { Barbell_Squat: 120 });
    const all = plan.days.flatMap((d) => d.exercises);
    expect(all.find((e) => e.exerciseId === 'Barbell_Squat')!.weightKg).toBe(85);
    expect(all.filter((e) => e.exerciseId !== 'Barbell_Squat').every((e) => e.weightKg === null)).toBe(true);
  });
});

test.each([5, 6])('only the body, %i days: a "Puxar" day would have one exercise, so every day is full body, and it says so', (days) => {
  const plan = buildTraining({ ...INPUTS, gear: 'bodyweight', days });
  expect(plan.days).toHaveLength(days);
  expect(plan.days.every((d) => d.name.endsWith('Corpo inteiro') && d.exercises.length >= 3)).toBe(true);
  expect(plan.notes.join()).toMatch(/todos os dias são de corpo inteiro/);
});

test('whatever hurts and whatever there is to train with, no day is nearly empty', () => {
  const zones = ['shoulders', 'lower_back', 'knees', 'wrists'] as const;
  const empty: string[] = [];
  for (const gear of ['gym', 'dumbbells', 'bodyweight'] as const)
    for (let mask = 0; mask < 16; mask++)
      for (const days of [2, 3, 4, 5, 6])
        for (const minutes of [30, 60]) {
          const avoid = zones.filter((_, i) => mask & (1 << i));
          const { days: week } = buildTraining({ ...INPUTS, gear, avoid, days, minutes, goal: 'strength' });
          if (week.some((d) => d.exercises.length < (gear === 'bodyweight' ? 1 : 2))) empty.push(`${gear}, ${avoid.join('+')}, ${days} days, ${minutes} min: ${week.map((d) => d.exercises.length)}`);
        }
  expect(empty).toEqual([]);
});
