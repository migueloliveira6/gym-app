import { MUSCLE_NAMES } from '@/domain/coach/training';
import type { Activity, CoachMuscle, Experience, Gear, Goal, Restriction, Zone } from '@/domain/coach/types';

/** What the answers of the coach's questions are called, in the order they are shown. */
export const GOALS: [Goal, string][] = [
  ['muscle', 'Ganhar massa'],
  ['fat_loss', 'Perder gordura'],
  ['strength', 'Ganhar força'],
  ['maintain', 'Manter'],
];
export const EXPERIENCES: [Experience, string][] = [
  ['beginner', 'Menos de 1 ano'],
  ['intermediate', '1 a 3 anos'],
  ['advanced', 'Mais de 3 anos'],
];
export const GEARS: [Gear, string][] = [
  ['gym', 'Ginásio completo'],
  ['dumbbells', 'Halteres em casa'],
  ['bodyweight', 'Só peso corporal'],
];
export const ZONES: [Zone, string][] = [
  ['shoulders', 'Ombros'],
  ['lower_back', 'Lombar'],
  ['knees', 'Joelhos'],
  ['wrists', 'Pulsos'],
];
export const PRIORITIES = Object.entries(MUSCLE_NAMES).map(([key, name]) => [key, name[0].toUpperCase() + name.slice(1)]) as [CoachMuscle, string][];
export const ACTIVITIES: [Activity, string][] = [
  ['sedentary', 'Sedentário'],
  ['light', 'Ligeiro'],
  ['moderate', 'Moderado'],
  ['very_active', 'Muito ativo'],
];
export const RESTRICTIONS: [Restriction, string][] = [
  ['vegetarian', 'Vegetariano'],
  ['vegan', 'Vegano'],
  ['lactose_free', 'Sem lactose'],
  ['gluten_free', 'Sem glúten'],
];
export const FOOD_GROUPS: [string, string][] = [
  ['protein', 'Proteína'],
  ['carbs', 'Hidratos'],
  ['fat', 'Gordura'],
  ['plants', 'Fruta e legumes'],
];

export const DISCLAIMER = 'Isto não é aconselhamento médico nem nutricional profissional.';
export const goalLabel = (goal: Goal) => GOALS.find(([key]) => key === goal)![1];
