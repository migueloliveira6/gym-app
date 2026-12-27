import type { CoachInputs, CoachPlan } from '@/domain/coach/types';

import { BENCH, FLYES } from './fixtures';

export const INPUTS: CoachInputs = {
  sex: 'male',
  bodyweightKg: 80,
  kcalAdjust: 0,
  age: 25,
  heightCm: 180,
  goal: 'muscle',
  experience: 'intermediate',
  days: 4,
  minutes: 60,
  gear: 'gym',
  avoid: [],
  priorities: [],
  activity: 'light',
  meals: 4,
  restrictions: [],
  excludedFoods: [],
};

/** A small plan written by hand: one day with a compound and an isolation exercise. */
export function samplePlan(patch: Partial<CoachPlan> = {}): CoachPlan {
  const createdAt = patch.createdAt ?? '2026-06-01T10:00:00.000Z';
  return {
    id: 'plan-1',
    createdAt,
    engineVersion: 1,
    inputs: INPUTS,
    training: {
      days: [
        {
          name: 'Dia A · Superior',
          exercises: [
            { exerciseId: BENCH, targetSets: 3, targetReps: 10, repsMin: 6, restSeconds: 120, muscle: 'chest', compound: true, weightKg: 60, why: 'Peito.' },
            { exerciseId: FLYES, targetSets: 2, targetReps: 12, repsMin: 10, restSeconds: 90, muscle: 'chest', compound: false, weightKg: null, why: 'Peito.' },
          ],
        },
      ],
      notes: [],
      variant: 0,
      since: createdAt,
      routineIds: [],
    },
    nutrition: { why: [], meals: [], notes: [] },
    targets: { kcal: 2800, proteinG: 144, fatG: 78, carbsG: 380, since: createdAt },
    ...patch,
  };
}
