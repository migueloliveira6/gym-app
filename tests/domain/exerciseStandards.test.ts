import seedJson from '../../assets/exercises.json';

import { exerciseInfo } from '@/domain/exerciseInfo';
import { NOT_RANKED, OWN_FACTORS, rankScale } from '@/domain/exerciseStandards';

const WEIGHTED = ['barbell', 'dumbbell', 'cable', 'machine', 'kettlebells', 'e-z curl bar'];
const STRENGTH = ['strength', 'powerlifting', 'olympic weightlifting', 'strongman'];

const seeded = seedJson.map((e) => ({ ...e, rankedKey: null }));
const byId = new Map(seeded.map((e) => [e.id, e]));
const scaleOf = (id: string) => rankScale(byId.get(id)!);

describe('exerciseInfo', () => {
  test('what the source says about an exercise', () => {
    expect(exerciseInfo('Barbell_Bench_Press_-_Medium_Grip')).toEqual({
      secondaryMuscles: ['shoulders', 'triceps'],
      equipment: 'barbell',
      mechanic: 'compound',
      category: 'strength',
    });
  });

  test('nothing for a custom exercise', () => {
    expect(exerciseInfo('3f1c0b9e-custom')).toBeNull();
  });
});

describe('rankScale', () => {
  test('every id in the tables exists in assets/exercises.json, and only once', () => {
    const ids = [...Object.values(OWN_FACTORS).flatMap((factors) => Object.keys(factors)), ...NOT_RANKED];
    expect(ids.filter((id) => !byId.has(id))).toEqual([]);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  test('every strength exercise done with weight has a rank, unless it is in the exceptions', () => {
    const without = seeded.filter((e) => WEIGHTED.includes(e.equipment ?? '') && STRENGTH.includes(e.category) && !rankScale(e));
    expect(without.map((e) => e.id).sort()).toEqual(
      [...NOT_RANKED].filter((id) => WEIGHTED.includes(byId.get(id)!.equipment ?? '')).sort(),
    );
  });

  test('the factors are sensible numbers', () => {
    const odd = seeded.filter((e) => {
      const scale = rankScale(e);
      return scale !== null && !(scale.factor >= 0.05 && scale.factor <= 2);
    });
    expect(odd.map((e) => e.id)).toEqual([]);
  });

  test('an exercise linked to a ranked lift is that lift', () => {
    expect(rankScale({ ...byId.get('Dumbbell_Flyes')!, rankedKey: 'bench' })).toEqual({ lift: 'bench', factor: 1 });
  });

  test('close relatives of the five lifts sit where they should', () => {
    expect(scaleOf('Dumbbell_Bench_Press')).toEqual({ lift: 'bench', factor: 0.4 }); // one dumbbell
    expect(scaleOf('Leg_Press')!.lift).toBe('squat');
    expect(scaleOf('Leg_Press')!.factor).toBeGreaterThan(1);
    expect(scaleOf('Trap_Bar_Deadlift')!.lift).toBe('deadlift'); // "other" equipment, but listed
  });

  test.each(['Pullups', 'Pushups', 'Barbell_Ab_Rollout', 'Running_Treadmill', 'Band_Pull_Apart', 'Farmers_Walk'])(
    '%s has no rank: the weight does not say how strong you are',
    (id) => {
      expect(byId.has(id)).toBe(true);
      expect(scaleOf(id)).toBeNull();
    },
  );

  test('custom exercises are ranked by muscle and equipment', () => {
    const custom = { id: 'custom', muscleGroup: 'chest', rankedKey: null };
    expect(rankScale({ ...custom, equipment: 'dumbbell' })?.lift).toBe('bench');
    expect(rankScale({ ...custom, equipment: null })).toBeNull();
    expect(rankScale({ ...custom, equipment: 'body only' })).toBeNull();
  });

  test('every muscle has a fallback', () => {
    for (const muscleGroup of new Set(seeded.map((e) => e.muscleGroup))) {
      expect(rankScale({ id: 'custom', muscleGroup, equipment: 'machine', rankedKey: null })).not.toBeNull();
    }
  });
});
