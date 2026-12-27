import FOODS from '../../../assets/foods.json';
import { formatKg, formatVolume } from '../format';
import type { Sex } from '../standards';
import { MEALS } from './meals';
import type { Activity, CoachInputs, Goal, Macros, MealOption, NutritionPlan } from './types';

/**
 * The nutrition half of the coach: fixed rules, no chance. The rules are explained in Portuguese in
 * docs/treinador.md; the numbers to tune are the constants below and the lists in meals.ts.
 */

const MIN_AGE = 18;
/** Never less than this, whatever the goal or the scale say. */
export const KCAL_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
const ACTIVITY: Record<Activity, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, very_active: 1.725 };
/** Added to the activity factor for each training day of the week. */
const TRAINING_DAY = 0.025;
/** Change to the calories that keep the weight. */
const GOAL_CHANGE: Record<Goal, number> = { muscle: 0.1, fat_loss: -0.2, strength: 0, maintain: 0 };
const PROTEIN_PER_KG: Record<Goal, number> = { muscle: 1.8, fat_loss: 2, strength: 1.8, maintain: 1.6 };
const FAT_PER_KG = 0.6;
const FAT_SHARE = 0.25;
/** The daily deficit that loses 1 % of the weight a week: 7700 kcal/kg × 0.01 / 7 days. */
const MAX_DEFICIT_PER_KG = 11;
export const HEALTHY_BMI = 18.5;
const HIGH_BMI = 30;

/** Together the meals may miss the day's targets by this much. */
const KCAL_MARGIN = 0.05;
const PROTEIN_MARGIN = 10;
const OPTIONS = 2;
/** The smallest portion worth putting on a plate, as a part of the biggest (`maxGrams`). */
const MIN_PORTION = { protein: 0.15, carbs: 0.1 };

type Person = Pick<CoachInputs, 'bodyweightKg' | 'heightCm'>;
export const bmi = ({ bodyweightKg, heightCm }: Person) => bodyweightKg / (heightCm / 100) ** 2;

/** Mifflin-St Jeor: the kcal a day at complete rest. */
export function basalRate({ sex, bodyweightKg, heightCm, age }: CoachInputs): number {
  return 10 * bodyweightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

/** The kcal a day that keep the weight. */
const maintenanceRate = (inputs: CoachInputs) => basalRate(inputs) * (ACTIVITY[inputs.activity] + TRAINING_DAY * inputs.days);

/** Wants to lose fat, but is already too light: gets no deficit. */
const tooLight = (inputs: CoachInputs) => inputs.goal === 'fat_loss' && bmi(inputs) < HEALTHY_BMI;

/** The day's targets; null under 18. */
export function nutritionTargets(inputs: CoachInputs): Macros | null {
  const { sex, age, goal, bodyweightKg, heightCm, kcalAdjust } = inputs;
  if (age < MIN_AGE) return null;

  const maintenance = maintenanceRate(inputs);
  let change = tooLight(inputs) ? 0 : maintenance * GOAL_CHANGE[goal];
  if (goal === 'fat_loss') change = Math.max(change, -MAX_DEFICIT_PER_KG * bodyweightKg);

  // Fat tissue does not need protein: above a BMI of 30 the weight at 30 is what counts.
  const weight = Math.min(bodyweightKg, HIGH_BMI * (heightCm / 100) ** 2);
  const proteinG = Math.round(PROTEIN_PER_KG[goal] * weight);
  const minFatG = Math.ceil(FAT_PER_KG * weight);
  const floor = Math.max(KCAL_FLOOR[sex], 4 * proteinG + 9 * minFatG);
  const kcal = Math.max(floor, Math.round((maintenance + change + kcalAdjust) / 10) * 10);
  const fatG = Math.max(minFatG, Math.round((kcal * FAT_SHARE) / 9));
  return { kcal, proteinG, fatG, carbsG: Math.max(0, Math.round((kcal - 4 * proteinG - 9 * fatG) / 4)) };
}

const to10 = (kcal: number) => formatVolume(Math.round(kcal / 10) * 10);

/** Where the targets come from, in a line each. */
function explain(inputs: CoachInputs, { kcal, proteinG, fatG, carbsG }: Macros): string[] {
  const { sex, goal, days, kcalAdjust } = inputs;
  const change = `${Math.abs(GOAL_CHANGE[goal]) * 100} %`;
  const goalWhy: Record<Goal, string> = {
    muscle: `Para ganhar massa somei ${change}.`,
    fat_loss: `Para perder gordura tirei até ${change}, sem passar de 1 % do teu peso por semana.`,
    strength: 'Para ganhar força comes o que gastas.',
    maintain: 'Para manter comes o que gastas.',
  };
  let calories = `Calorias: em repouso gastas cerca de ${to10(basalRate(inputs))} kcal, e com a tua atividade e ${days} treinos por semana cerca de ${to10(maintenanceRate(inputs))}. `;
  calories += tooLight(inputs) ? 'Não cortei, porque o teu peso já está abaixo do saudável.' : goalWhy[goal];
  if (kcalAdjust) calories += ` Inclui ${kcalAdjust > 0 ? '+' : '−'}${Math.abs(kcalAdjust)} kcal que aceitaste pelas tuas pesagens.`;
  if (kcal === KCAL_FLOOR[sex]) calories += ` Ficou no mínimo de ${formatVolume(kcal)} kcal, que nunca passo para baixo.`;
  return [
    calories,
    `Proteína: ${proteinG} g, ${formatKg(PROTEIN_PER_KG[goal])} g por kg de peso, para construir e segurar músculo.`,
    `Gordura: ${fatG} g, cerca de um quarto das calorias e nunca menos de ${formatKg(FAT_PER_KG)} g por kg, para as hormonas e as vitaminas.`,
    `Hidratos: ${carbsG} g, o que sobra das calorias. São a energia dos treinos.`,
  ];
}

export type Food = (typeof FOODS)[number];
type Item = { food: Food; grams: number };
const GROUPS = ['protein', 'carbs', 'fat', 'plants'];
const total = (items: Item[], key: 'kcal' | 'protein' | 'carbs' | 'fat') => items.reduce((sum, i) => sum + (i.food[key] * i.grams) / 100, 0);
const to5 = (grams: number) => Math.round(grams / 5) * 5;

function allowed(food: Food, { restrictions, excludedFoods }: CoachInputs): boolean {
  return (
    !excludedFoods.includes(food.id) &&
    !(restrictions.includes('vegan') && !food.tags.includes('vegan')) &&
    !(restrictions.includes('vegetarian') && !food.tags.includes('vegetarian')) &&
    !(restrictions.includes('lactose_free') && food.tags.includes('lactose')) &&
    !(restrictions.includes('gluten_free') && food.tags.includes('gluten')) &&
    (food.id !== 'pao-sem-gluten' || restrictions.includes('gluten_free'))
  );
}

/**
 * The grams of each food that reach the meal's target: the protein first, then the fat, and the carbs
 * close the calories. As every food has a bit of everything, it goes round until the grams settle.
 * Null when a portion would be too big or too small, or the meal misses the target.
 */
function weigh(target: Macros, margin: { kcal: number; protein: number }, fixed: Item[], protein: Food, fat: Food, carbs: Food[]): Item[] | null {
  if (!carbs.length) return null;
  const p = { food: protein, grams: 0 };
  const f = { food: fat, grams: 0 };
  const c = { food: carbs[0], grams: 0 };
  const items = [p, c, f, ...fixed];
  const reach = (item: Item, key: 'kcal' | 'protein' | 'fat', wanted: number) => {
    item.grams = 0;
    item.grams = Math.max(0, ((wanted - total(items, key)) / item.food[key]) * 100);
  };
  for (let round = 0, before = -1; round < 30 && Math.abs(c.grams - before) > 0.5; round++) {
    before = c.grams;
    reach(p, 'protein', target.proteinG);
    reach(f, 'fat', target.fatG);
    reach(c, 'kcal', target.kcal);
  }
  // A big meal takes a full portion of one and goes on with the next: rice and beans.
  if (c.grams > c.food.maxGrams) return weigh(target, margin, [{ food: c.food, grams: c.food.maxGrams }, ...fixed], protein, fat, carbs.slice(1));

  p.grams = to5(p.grams);
  f.grams = to5(f.grams);
  reach(c, 'kcal', target.kcal);
  c.grams = to5(c.grams);
  if (p.grams > p.food.maxGrams || f.grams > f.food.maxGrams || c.grams > c.food.maxGrams) return null;
  if (p.grams < p.food.maxGrams * MIN_PORTION.protein || c.grams < c.food.maxGrams * MIN_PORTION.carbs) return null;
  if (Math.abs(total(items, 'kcal') - target.kcal) > margin.kcal || Math.abs(total(items, 'protein') - target.proteinG) > margin.protein) return null;
  return items.filter((i) => i.grams > 0).sort((a, b) => GROUPS.indexOf(a.food.group) - GROUPS.indexOf(b.food.group));
}

/** The day's meals, each with 2 options that reach the same target, so any mix of them adds up. */
export function buildMeals(inputs: CoachInputs, targets: Macros | null): NutritionPlan {
  if (!targets) {
    return { why: [], meals: [], notes: ['Com menos de 18 anos não faço plano de nutrição: o corpo ainda está a crescer. Fala com um profissional, médico ou nutricionista.'] };
  }
  const why = explain(inputs, targets);
  const notes: string[] = [];
  if (tooLight(inputs)) {
    notes.push('O teu peso já está abaixo do saudável para a tua altura, por isso não cortei calorias. Fala com um profissional antes de tentares perder mais.');
  }
  if (inputs.restrictions.some((r) => r === 'gluten_free' || r === 'lactose_free')) {
    notes.push('Confirma os rótulos: a aveia, o pão e outros produtos embalados podem ter vestígios ou ingredientes que evitas.');
  }

  const template = MEALS[inputs.meals];
  const shares = template.reduce((sum, m) => sum + m.share, 0);
  const margin = { kcal: (KCAL_MARGIN * targets.kcal) / template.length, protein: PROTEIN_MARGIN / template.length };
  const timesUsed = new Map<Food, number>();
  /** The ones the answers allow, the least used so far first. */
  const pick = (ids: string[]) =>
    ids
      .map((id) => FOODS.find((f) => f.id === id)!)
      .filter((f) => allowed(f, inputs))
      .sort((a, b) => (timesUsed.get(a) ?? 0) - (timesUsed.get(b) ?? 0));

  const meals = template.map(({ name, share, menu }) => {
    const part = share / shares;
    const target = { kcal: targets.kcal * part, proteinG: targets.proteinG * part, fatG: targets.fatG * part, carbsG: targets.carbsG * part };
    const options: MealOption[] = [];
    const proteins: Food[] = [];

    function nextOption(): Item[] | null {
      const [carbs, fats, [plant]] = [pick(menu.carbs), pick(menu.fat), pick(menu.plants)];
      if (!plant) return null;
      const sources = pick(menu.protein);
      const others = sources.filter((f) => !proteins.includes(f));
      // A small meal may only have room for half the fruit; a strict diet may have to repeat the protein.
      for (const [from, grams] of [[others, plant.maxGrams], [others, to5(plant.maxGrams / 2)], [sources, plant.maxGrams], [sources, to5(plant.maxGrams / 2)]] as const)
        for (const protein of from)
          for (const fat of fats)
            for (let first = 0; first < carbs.length; first++) {
              const items = weigh(target, margin, [{ food: plant, grams }], protein, fat, [...carbs.slice(first), ...carbs.slice(0, first)]);
              if (items) return items;
            }
      return null;
    }

    while (options.length < OPTIONS) {
      const items = nextOption();
      if (!items) break;
      items.forEach(({ food }) => timesUsed.set(food, (timesUsed.get(food) ?? 0) + 1));
      proteins.push(items[0].food);
      options.push({
        items: items.map(({ food, grams }) => ({ name: food.name, grams })),
        kcal: Math.round(total(items, 'kcal')),
        proteinG: Math.round(total(items, 'protein')),
        fatG: Math.round(total(items, 'fat')),
        carbsG: Math.round(total(items, 'carbs')),
      });
    }
    return { name, options };
  });

  if (meals.some((m) => m.options.length === 0)) {
    return { why, meals: [], notes: [...notes, 'Não consegui montar refeições que somem os teus alvos. Exclui menos alimentos ou muda o número de refeições.'] };
  }
  const short = meals.filter((m) => m.options.length < OPTIONS).map((m) => m.name.toLowerCase());
  if (short.length) notes.push(`Com estas restrições só encontrei uma alternativa para: ${short.join(', ')}.`);
  return { why, meals, notes };
}
