import type { Sex } from '../standards';

export type Goal = 'muscle' | 'fat_loss' | 'strength' | 'maintain';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type Gear = 'gym' | 'dumbbells' | 'bodyweight';
/** Where it hurts: exercises that load these are left out. */
export type Zone = 'shoulders' | 'lower_back' | 'knees' | 'wrists';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'very_active';
export type Restriction = 'vegetarian' | 'vegan' | 'lactose_free' | 'gluten_free';
/** The muscles the coach plans for. "back" is lats and middle back together. */
export type CoachMuscle =
  | 'chest' | 'back' | 'shoulders' | 'quadriceps' | 'hamstrings' | 'glutes' | 'biceps' | 'triceps' | 'calves' | 'abdominals';

/** What the questionnaire asks. */
export type CoachAnswers = {
  age: number;
  heightCm: number;
  goal: Goal;
  experience: Experience;
  /** Training days a week, 2 to 6. */
  days: number;
  /** Per session. */
  minutes: number;
  gear: Gear;
  avoid: Zone[];
  /** Up to 2. */
  priorities: CoachMuscle[];
  activity: Activity;
  /** Meals a day, 3 to 5. */
  meals: number;
  restrictions: Restriction[];
  /** Ids of assets/foods.json. */
  excludedFoods: string[];
};

export type CoachInputs = CoachAnswers & {
  sex: Sex;
  bodyweightKg: number;
  /** Learned from the bodyweight trend: added to the calculated calories. */
  kcalAdjust: number;
};

/** One exercise of a day: the fields of routine_exercises, plus what the coach needs to follow it. */
export type PlanExercise = {
  exerciseId: string;
  targetSets: number;
  /** The top of the rep range. */
  targetReps: number;
  restSeconds: number;
  repsMin: number;
  muscle: CoachMuscle;
  compound: boolean;
  /** Null: nothing to calculate it from. */
  weightKg: number | null;
  /** When the weight was last decided (ISO); missing means with the plan. */
  weightAt?: string;
  why: string;
};

export type PlanDay = { name: string; exercises: PlanExercise[] };

export type TrainingPlan = {
  days: PlanDay[];
  /** What was cut or left out, and why. */
  notes: string[];
  /** How many times "Variar exercícios" was pressed. */
  variant: number;
  /** When these exercises and weights were chosen (ISO). */
  since: string;
  /** When a plan with fewer days was last turned down (ISO). */
  daysRejectedAt?: string;
  /** The routines made from it, one per day; empty until then. */
  routineIds: string[];
};

export type Macros = { kcal: number; proteinG: number; fatG: number; carbsG: number };
/** `since`: when these calories started (ISO). */
export type Targets = Macros & { since: string };

/** The food's name is copied, so an old plan reads the same if the table changes. */
export type MealOption = Macros & { items: { name: string; grams: number }[] };
export type Meal = { name: string; options: MealOption[] };
/** `why`: where the targets come from, a line each. */
export type NutritionPlan = { why: string[]; meals: Meal[]; notes: string[] };

export type CoachPlan = {
  id: string;
  /** ISO 8601 UTC. */
  createdAt: string;
  engineVersion: number;
  inputs: CoachInputs;
  training: TrainingPlan;
  nutrition: NutritionPlan;
  /** Null when there is no nutrition plan (under 18). */
  targets: Targets | null;
};
