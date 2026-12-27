import foods from '../../../assets/foods.json';
import { basalRate, buildMeals, KCAL_FLOOR, nutritionTargets } from '@/domain/coach/nutrition';
import { MEALS } from '@/domain/coach/meals';
import type { CoachInputs, Meal, MealOption, Restriction } from '@/domain/coach/types';

import { INPUTS } from '../../helpers/coachPlan';

const byName = new Map(foods.map((f) => [f.name, f]));
const inputs = (patch: Partial<CoachInputs> = {}): CoachInputs => ({ ...INPUTS, ...patch });
const plan = (patch: Partial<CoachInputs> = {}) => {
  const i = inputs(patch);
  return { targets: nutritionTargets(i)!, ...buildMeals(i, nutritionTargets(i)) };
};
const foodsOf = (meals: Meal[]) => meals.flatMap((m) => m.options.flatMap((o) => o.items.map((i) => byName.get(i.name)!)));

/** Every way of picking one option for each meal. */
const daysFrom = (meals: Meal[]) => meals.reduce<MealOption[][]>((days, meal) => days.flatMap((d) => meal.options.map((o) => [...d, o])), [[]]);
/** What the day really has, counted from the grams and the food table. */
const total = (day: MealOption[], key: 'kcal' | 'protein') =>
  day.flatMap((o) => o.items).reduce((sum, i) => sum + (byName.get(i.name)![key] * i.grams) / 100, 0);

describe('assets/foods.json', () => {
  test('60 to 80 foods, each with its source and values that add up', () => {
    expect(foods.length).toBeGreaterThanOrEqual(60);
    expect(foods.length).toBeLessThanOrEqual(80);
    expect(new Set(foods.map((f) => f.id)).size).toBe(foods.length);
    expect(new Set(foods.map((f) => f.fdcId)).size).toBe(foods.length);
    for (const f of foods) {
      const fromMacros = 4 * f.protein + 4 * f.carbs + 9 * f.fat;
      expect([f.id, Math.abs(f.kcal - fromMacros) <= Math.max(20, 0.2 * f.kcal)]).toEqual([f.id, true]);
    }
  });

  test('what is vegan is vegetarian and has no lactose', () => {
    for (const f of foods.filter((x) => x.tags.includes('vegan'))) {
      expect(f.tags).toContain('vegetarian');
      expect(f.tags).not.toContain('lactose');
    }
  });
});

describe('targets', () => {
  test('Mifflin-St Jeor, for a man and a woman', () => {
    expect(basalRate(inputs())).toBe(1805); // 10×80 + 6.25×180 − 5×25 + 5
    expect(basalRate(inputs({ sex: 'female', bodyweightKg: 60, heightCm: 165, age: 30 }))).toBe(1320.25);
  });

  test.each([
    ['maintain', 2980, 128],
    ['strength', 2980, 144],
    ['muscle', 3280, 144],
    ['fat_loss', 2380, 160],
  ] as const)('%s: %i kcal and %i g of protein', (goal, kcal, proteinG) => {
    // 1805 × (1.55 + 4 × 0.025) = 2978
    expect(nutritionTargets(inputs({ goal, activity: 'moderate' }))).toMatchObject({ kcal, proteinG });
  });

  test('more training days, more calories', () => {
    expect(nutritionTargets(inputs({ days: 6 }))!.kcal).toBeGreaterThan(nutritionTargets(inputs({ days: 2 }))!.kcal);
  });

  test('never under the floor, not even with an adjustment', () => {
    const small = inputs({ sex: 'female', bodyweightKg: 45, heightCm: 150, age: 60, activity: 'sedentary', days: 2, goal: 'fat_loss' });
    expect(nutritionTargets(small)!.kcal).toBe(KCAL_FLOOR.female);
    expect(nutritionTargets({ ...small, kcalAdjust: -600 })!.kcal).toBe(KCAL_FLOOR.female);
    expect(nutritionTargets(inputs({ goal: 'fat_loss', kcalAdjust: -3000 }))!.kcal).toBe(KCAL_FLOOR.male);
  });

  test('the adjustment learned from the scale is added', () => {
    expect(nutritionTargets(inputs({ kcalAdjust: 150 }))!.kcal - nutritionTargets(inputs())!.kcal).toBe(150);
  });

  test('protein 1.6 to 2.2 g/kg, at least 0.6 g/kg of fat, and the macros add up to the calories', () => {
    for (const goal of ['muscle', 'fat_loss', 'strength', 'maintain'] as const)
      for (const bodyweightKg of [50, 65, 80, 95]) {
        const t = nutritionTargets(inputs({ goal, bodyweightKg }))!;
        expect(t.proteinG / bodyweightKg).toBeGreaterThanOrEqual(1.59);
        expect(t.proteinG / bodyweightKg).toBeLessThanOrEqual(2.21);
        expect(t.fatG / bodyweightKg).toBeGreaterThanOrEqual(0.59);
        expect(Math.abs(4 * t.proteinG + 4 * t.carbsG + 9 * t.fatG - t.kcal)).toBeLessThanOrEqual(10);
      }
  });

  test('above a BMI of 30 the protein stops growing with the weight', () => {
    const heavy = nutritionTargets(inputs({ goal: 'fat_loss', bodyweightKg: 140 }))!;
    expect(heavy.proteinG).toBe(Math.round(2 * 30 * 1.8 * 1.8));
  });

  test('losing fat never means more than 1 % of the weight a week', () => {
    for (const sex of ['male', 'female'] as const)
      for (const activity of ['sedentary', 'very_active'] as const)
        for (const heightCm of [150, 175, 200])
          for (const bodyweightKg of [45, 60, 80, 120])
            for (const age of [18, 70]) {
              const person = { sex, activity, heightCm, bodyweightKg, age, days: 6 };
              const cut = nutritionTargets(inputs({ ...person, goal: 'maintain' }))!.kcal - nutritionTargets(inputs({ ...person, goal: 'fat_loss' }))!.kcal;
              expect((cut * 7) / 7700).toBeLessThanOrEqual(bodyweightKg * 0.01 + 0.01);
            }
  });

  test('someone already underweight is not put on a diet', () => {
    const thin = { goal: 'fat_loss', bodyweightKg: 55 } as const; // BMI 17
    expect(nutritionTargets(inputs(thin))!.kcal).toBe(nutritionTargets(inputs({ ...thin, goal: 'maintain' }))!.kcal);
    expect(plan(thin).notes.join()).toMatch(/peso.*abaixo do saudável/);
  });

  test('under 18 there is no nutrition plan, only the advice to see a professional', () => {
    const young = inputs({ age: 17 });
    expect(nutritionTargets(young)).toBeNull();
    const { meals, notes } = buildMeals(young, null);
    expect(meals).toEqual([]);
    expect(notes.join()).toMatch(/profissional/);
    expect(nutritionTargets(inputs({ age: 18 }))).not.toBeNull();
  });
});

describe('the numbers are explained', () => {
  const why = (patch: Partial<CoachInputs> = {}) => plan(patch).why.join('\n');

  test('from the resting rate to the target, and one line for each macro', () => {
    const lines = plan({ activity: 'moderate' }).why;
    expect(lines).toHaveLength(4);
    expect(lines[0].replace(/\u00a0/g, ' ')).toBe(
      'Calorias: em repouso gastas cerca de 1 810 kcal, e com a tua atividade e 4 treinos por semana cerca de 2 980. Para ganhar massa somei 10 %.',
    );
    expect(lines[1]).toContain('1,8 g por kg');
  });

  test('says when the floor, the scale or a low weight changed the numbers', () => {
    expect(why({ kcalAdjust: -100 })).toMatch(/−100 kcal/);
    expect(why()).not.toMatch(/pesagens/);
    expect(why({ sex: 'female', bodyweightKg: 45, heightCm: 150, age: 60, activity: 'sedentary', days: 2, goal: 'fat_loss' })).toMatch(/mínimo de 1\u00a0200 kcal/);
    expect(why({ goal: 'fat_loss', bodyweightKg: 55 })).toMatch(/Não cortei/);
  });
});

describe('meals', () => {
  test.each([
    [3, ['Pequeno-almoço', 'Almoço', 'Jantar']],
    [4, ['Pequeno-almoço', 'Almoço', 'Lanche', 'Jantar']],
    [5, ['Pequeno-almoço', 'Almoço', 'Lanche', 'Jantar', 'Ceia']],
  ])('%i meals, each with two different options', (count, names) => {
    const { meals } = plan({ meals: count });
    expect(meals.map((m) => m.name)).toEqual(names);
    for (const { options } of meals) {
      expect(options).toHaveLength(2);
      expect(options[0].items[0].name).not.toBe(options[1].items[0].name);
    }
  });

  test('the grams go in steps of 5 and stay within a sensible portion', () => {
    for (const { options } of plan({ bodyweightKg: 100, activity: 'very_active' }).meals)
      for (const { items } of options)
        for (const { name, grams } of items) {
          expect(grams % 5).toBe(0);
          expect(grams).toBeGreaterThan(0);
          expect(grams).toBeLessThanOrEqual(byName.get(name)!.maxGrams);
        }
  });

  const DIETS: Restriction[][] = [[], ['vegetarian'], ['vegan'], ['lactose_free'], ['gluten_free'], ['vegetarian', 'gluten_free', 'lactose_free'], ['vegan', 'gluten_free']];
  test.each(DIETS.map((d) => [d.join(' + ') || 'no restrictions', d] as const))(
    '%s: whichever options are picked, the day is within 5 %% of the calories and 10 g of the protein',
    (_, restrictions) => {
      const wrong: string[] = [];
      for (const sex of ['male', 'female'] as const)
        for (const bodyweightKg of [50, 65, 80, 100])
          for (const goal of ['muscle', 'fat_loss', 'maintain'] as const)
            for (const activity of ['sedentary', 'very_active'] as const)
              for (const meals of [3, 4, 5]) {
                const p = plan({ sex, bodyweightKg, heightCm: sex === 'male' ? 178 : 165, goal, activity, meals, restrictions });
                if (p.meals.length !== meals || p.meals.some((m) => m.options.length < 2)) wrong.push(`${sex} ${bodyweightKg} ${goal} ${activity} ${meals}: meals missing`);
                for (const day of daysFrom(p.meals)) {
                  const kcal = total(day, 'kcal') / p.targets.kcal - 1;
                  const protein = total(day, 'protein') - p.targets.proteinG;
                  if (Math.abs(kcal) > 0.05 || Math.abs(protein) > 10)
                    wrong.push(`${sex} ${bodyweightKg} ${goal} ${activity} ${meals}: ${(kcal * 100).toFixed(1)} %, ${protein.toFixed(0)} g of ${p.targets.proteinG}`);
                }
              }
      expect(wrong).toEqual([]);
    },
  );

  test('every meal has real portions of a protein, a carbs food and a fruit or vegetable, and fat from somewhere', () => {
    for (const patch of [{}, { goal: 'fat_loss', activity: 'sedentary', meals: 5, sex: 'female', bodyweightKg: 60, heightCm: 163 }, { bodyweightKg: 100, activity: 'very_active', meals: 3 }] as const)
      for (const option of plan(patch).meals.flatMap((m) => m.options)) {
        const items = option.items.map((i) => ({ ...byName.get(i.name)!, grams: i.grams }));
        expect(items.map((i) => i.group)).toEqual(expect.arrayContaining(['protein', 'carbs', 'plants']));
        for (const i of items) expect([i.id, i.grams, i.grams >= i.maxGrams * (i.group === 'protein' ? 0.15 : i.group === 'fat' ? 0 : 0.1)]).toEqual([i.id, i.grams, true]);
        expect(option.fatG).toBeGreaterThanOrEqual(3);
      }
  });

  test('gluten-free bread is only for who needs it', () => {
    const name = foods.find((f) => f.id === 'pao-sem-gluten')!.name;
    for (const meals of [3, 4, 5]) expect(JSON.stringify(plan({ meals, bodyweightKg: 100, activity: 'very_active' }).meals)).not.toContain(name);
  });

  test('the totals shown are the ones of the foods', () => {
    for (const option of plan().meals.flatMap((m) => m.options)) {
      expect(Math.abs(option.kcal - total([option], 'kcal'))).toBeLessThanOrEqual(1);
      expect(Math.abs(option.proteinG - total([option], 'protein'))).toBeLessThanOrEqual(1);
    }
  });

  test('restrictions: a vegan plan has nothing from animals, and so on', () => {
    for (const meals of [3, 4, 5]) {
      expect(foodsOf(plan({ meals, restrictions: ['vegan'] }).meals).every((f) => f.tags.includes('vegan'))).toBe(true);
      expect(foodsOf(plan({ meals, restrictions: ['vegetarian'] }).meals).every((f) => f.tags.includes('vegetarian'))).toBe(true);
      expect(foodsOf(plan({ meals, restrictions: ['lactose_free'] }).meals).some((f) => f.tags.includes('lactose'))).toBe(false);
      expect(foodsOf(plan({ meals, restrictions: ['gluten_free'] }).meals).some((f) => f.tags.includes('gluten'))).toBe(false);
    }
  });

  test('an excluded food never appears', () => {
    const excludedFoods = ['frango', 'arroz', 'azeite', 'brocolos'];
    const { meals } = plan({ excludedFoods });
    expect(foodsOf(meals).filter((f) => excludedFoods.includes(f.id))).toEqual([]);
    expect(meals).toHaveLength(4);
  });

  test('with too much excluded there are no meals, and the plan says why', () => {
    const { meals, notes } = plan({ excludedFoods: foods.filter((f) => f.group === 'protein').map((f) => f.id) });
    expect(meals).toEqual([]);
    expect(notes.join()).toMatch(/Exclui menos alimentos/);
  });

  test('the same answers always give the same meals', () => {
    expect(plan({ meals: 5 })).toEqual(plan({ meals: 5 }));
  });
});

test('the menus only name foods of the table, and every food is in some menu', () => {
  const ids = MEALS[5].flatMap(({ menu }) => Object.values(menu).flat());
  expect(ids.filter((id) => !foods.some((f) => f.id === id))).toEqual([]);
  expect(foods.map((f) => f.id).filter((id) => !ids.includes(id))).toEqual([]);
});
