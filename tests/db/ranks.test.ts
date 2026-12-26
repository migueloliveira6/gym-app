import type { Db } from '@/db/Db';
import { latestBodyweight, listBodyweight, setBodyweight } from '@/db/repos/bodyweight';
import { archiveExercise, createExercise, getExercise } from '@/db/repos/exercises';
import { getSetting, setSetting } from '@/db/repos/settings';
import { computeRanks, exerciseRank, rankUps, workoutRanks, type RanksView } from '@/domain/rankView';
import { stepOf } from '@/domain/ranks';

import { BENCH, createSeededDb, FLYES, logWorkout, PULLUPS, SQUAT } from '../helpers/fixtures';

let db: Db;
beforeEach(async () => {
  db = await createSeededDb();
});

async function ready(sex: 'male' | 'female' = 'male', kg = 80) {
  await setBodyweight(db, '2026-06-01', kg);
  await setSetting(db, 'sex', sex);
}

const lift = (view: RanksView, key: string) => (view.status === 'ok' ? view.lifts.find((l) => l.key === key) : undefined);

describe('settings', () => {
  test('a missing key reads as null; setting it twice keeps the last value', async () => {
    expect(await getSetting(db, 'sex')).toBeNull();
    await setSetting(db, 'sex', 'male');
    await setSetting(db, 'sex', 'female');
    expect(await getSetting(db, 'sex')).toBe('female');
  });
});

describe('bodyweight', () => {
  test('a second entry on the same day replaces the first', async () => {
    await setBodyweight(db, '2026-06-01', 80);
    await setBodyweight(db, '2026-06-01', 81.5);
    expect(await latestBodyweight(db)).toBe(81.5);
    expect(await listBodyweight(db)).toEqual([{ date: '2026-06-01', kg: 81.5 }]);
  });

  test('the latest is the most recent date', async () => {
    await setBodyweight(db, '2026-06-10', 79);
    await setBodyweight(db, '2026-06-01', 82);
    expect(await latestBodyweight(db)).toBe(79);
    expect((await listBodyweight(db)).map((e) => e.date)).toEqual(['2026-06-10', '2026-06-01']);
  });

  test.each([19.9, 400.1, 0, Number.NaN])('%p kg is refused with a RangeError', async (kg) => {
    await expect(setBodyweight(db, '2026-06-01', kg)).rejects.toThrow(RangeError);
    expect(await latestBodyweight(db)).toBeNull();
  });

  test('20 and 400 kg are allowed', async () => {
    await setBodyweight(db, '2026-06-01', 20);
    await setBodyweight(db, '2026-06-02', 400);
    expect(await latestBodyweight(db)).toBe(400);
  });

  test('none yet: null', async () => {
    expect(await latestBodyweight(db)).toBeNull();
  });
});

describe('computeRanks', () => {
  test('bench 100 × 1 at 80 kg (male) scores 3, and the overall rank is Ouro I', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]]]);
    const view = await computeRanks(db);

    expect(view.status).toBe('ok');
    expect(lift(view, 'bench')).toMatchObject({ name: 'Supino', e1rm: 100, ratio: 1.25, score: 3, level: { level: 3, step: 7, name: 'Ouro I' } });
    expect(lift(view, 'bench')?.nextTargetKg).toBe(113.4); // Ouro II: a third of the way from 1.25 to 1.75, × 80
    expect(view.status === 'ok' && view.overall).toMatchObject({ level: 3, step: 7, name: 'Ouro I' });
  });

  test('without bodyweight: missing_bodyweight', async () => {
    await setSetting(db, 'sex', 'male');
    expect(await computeRanks(db)).toEqual({ status: 'missing_bodyweight' });
  });

  test('without sex: missing_sex', async () => {
    await setBodyweight(db, '2026-06-01', 80);
    expect(await computeRanks(db)).toEqual({ status: 'missing_sex' });
  });

  test('lifts with no data have e1rm null and stay out of the overall mean', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]]]);
    const view = await computeRanks(db);

    expect(lift(view, 'squat')).toMatchObject({ e1rm: null, ratio: null, score: 0, level: { level: 0 } });
    expect(lift(view, 'squat')?.nextTargetKg).toBe(60); // Bronze: 0.75 × 80
    expect(view.status === 'ok' && view.overall.level).toBe(3); // only the bench counts
  });

  test('with no data at all the overall rank is Sem rank', async () => {
    await ready();
    const view = await computeRanks(db);
    expect(view.status === 'ok' && view.overall).toMatchObject({ level: 0, name: 'Sem rank' });
  });

  test('warm-ups and sets over 12 reps do not count', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[150, 1, { warmup: true }], [60, 15], [60, 5]]]]);
    expect(lift(await computeRanks(db), 'bench')?.e1rm).toBe(70);
  });

  test('a custom exercise linked to squat counts for the squat, best of all linked', async () => {
    await ready();
    const custom = await createExercise(db, { name: 'Agachamento no Smith', muscleGroup: 'quadriceps', rankedKey: 'squat' });
    await logWorkout(db, '2026-06-01T10:00:00Z', [[SQUAT, [[100, 5]]], [custom.id, [[140, 1]]]]);
    expect(lift(await computeRanks(db), 'squat')?.e1rm).toBe(140);
  });

  test('exercises not linked to one of the five lifts do not count for them', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[FLYES, [[40, 10]]]]);
    const view = await computeRanks(db);
    expect(view.status === 'ok' && view.lifts.every((l) => l.e1rm === null)).toBe(true);
    expect(view.status === 'ok' && view.overall.name).toBe('Sem rank');
  });

  test('the other exercises done with weight have their own rank, the highest first', async () => {
    await ready();
    const custom = await createExercise(db, { name: 'Press no cabo', muscleGroup: 'chest', equipment: 'cable' });
    await logWorkout(db, '2026-06-01T10:00:00Z', [
      [custom.id, [[30, 5]]],
      [FLYES, [[20, 1]]],
      [BENCH, [[100, 1]]],
      [PULLUPS, [[0, 10]]],
    ]);
    const view = await computeRanks(db);
    if (view.status !== 'ok') throw new Error(view.status);

    expect(view.exercises.map((e) => e.key)).toEqual([FLYES, custom.id]); // the bench is one of the five, pull-ups have no weight
    // a fifth of the bench: 0.25 of bodyweight is what 1.25 is on the bench
    expect(view.exercises[0]).toMatchObject({ name: 'Dumbbell Flyes', e1rm: 20, score: 3, level: { name: 'Ouro I' } });
    expect(view.exercises[0]).toMatchObject({ nextTargetKg: 22.7, nextLevelKg: 28 });
    expect(view.overall.name).toBe('Ouro I'); // still only the bench
  });

  test('exercises only done over 12 reps, or archived, are not listed', async () => {
    await ready();
    const old = await createExercise(db, { name: 'Curl antigo', muscleGroup: 'biceps', equipment: 'barbell' });
    await logWorkout(db, '2026-06-01T10:00:00Z', [[FLYES, [[20, 15]]], [old.id, [[40, 5]]]]);
    await archiveExercise(db, old.id);
    const view = await computeRanks(db);
    expect(view.status === 'ok' && view.exercises).toEqual([]);
  });

  test('changing sex changes the score', async () => {
    await ready('male');
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]]]);
    const male = lift(await computeRanks(db), 'bench')!.score;
    await setSetting(db, 'sex', 'female');
    const female = lift(await computeRanks(db), 'bench')!.score;
    expect(male).toBe(3);
    expect(female).toBe(4.5); // ratio 1.25 between 1.00 (Platina) and 1.50 (Diamante)
  });

  test('uses the latest bodyweight', async () => {
    await ready('male', 80);
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]]]);
    await setBodyweight(db, '2026-06-15', 100);
    expect(lift(await computeRanks(db), 'bench')?.ratio).toBe(1);
  });

  test('excludeWorkoutId leaves one workout out (ranks before it)', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[60, 1]]]]);
    const later = await logWorkout(db, '2026-06-08T10:00:00Z', [[BENCH, [[100, 1]]]]);
    expect(lift(await computeRanks(db, { excludeWorkoutId: later }), 'bench')?.e1rm).toBe(60);
  });
});

describe('exerciseRank', () => {
  const rankOf = async (id: string) => exerciseRank(db, (await getExercise(db, id))!);

  test('before the first set it says where Bronze starts', async () => {
    await ready();
    expect(await rankOf(FLYES)).toMatchObject({
      status: 'ok',
      rank: { key: FLYES, e1rm: null, level: { name: 'Sem rank' }, nextTargetKg: 8, nextLevelKg: 8 },
    });
  });

  test('an exercise linked to a lift shows the lift, with the best of all linked to it', async () => {
    await ready();
    const custom = await createExercise(db, { name: 'Supino no Smith', muscleGroup: 'chest', rankedKey: 'bench' });
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]], [custom.id, [[60, 1]]]]);
    expect(await rankOf(custom.id)).toMatchObject({ status: 'ok', rank: { key: 'bench', name: 'Supino', e1rm: 100 } });
  });

  test('null when the exercise has no rank; what is missing when it cannot be computed', async () => {
    expect(await rankOf(PULLUPS)).toBeNull();
    expect(await rankOf(FLYES)).toEqual({ status: 'missing_bodyweight' });
    await setBodyweight(db, '2026-06-01', 80);
    expect(await rankOf(FLYES)).toEqual({ status: 'missing_sex' });
  });
});

describe('workoutRanks', () => {
  test('every exercise of the workout once, in order, with its rank and where it came from', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[60, 1]]], [FLYES, [[20, 1]]]]);
    const id = await logWorkout(db, '2026-06-08T10:00:00Z', [
      [FLYES, [[18, 1]]],
      [BENCH, [[90, 1]]],
      [PULLUPS, [[0, 10]]],
      [BENCH, [[100, 1]]],
      [SQUAT, [[60, 15]]],
    ]);
    const view = await workoutRanks(db, id);
    if (view.status !== 'ok') throw new Error(view.status);

    expect(view.exercises.map((e) => [e.exercise.id, e.rank?.level.name ?? null, e.from])).toEqual([
      [FLYES, 'Ouro I', null], // did less than before: the rank stays
      [BENCH, 'Ouro I', 4], // was Prata I
      [PULLUPS, null, null],
      [SQUAT, 'Sem rank', null], // over 12 reps
    ]);
    expect(view.overall).toMatchObject({ name: 'Ouro I' });
    expect(view.best).toEqual({ key: 'overall', name: 'Geral', from: 4, to: 7 });
  });

  test('the best news is the overall rank, else the highest rank reached', async () => {
    await ready();
    const custom = await createExercise(db, { name: 'Press no cabo', muscleGroup: 'chest', equipment: 'cable' });
    const id = await logWorkout(db, '2026-06-01T10:00:00Z', [[custom.id, [[30, 5]]], [FLYES, [[20, 1]]]]);
    expect(await workoutRanks(db, id)).toMatchObject({ overall: null, best: { key: FLYES, to: 7 } });

    const same = await logWorkout(db, '2026-06-08T10:00:00Z', [[FLYES, [[10, 1]]]]);
    expect(await workoutRanks(db, same)).toMatchObject({ best: null });
  });

  test('says what is missing', async () => {
    const id = await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[60, 1]]]]);
    expect(await workoutRanks(db, id)).toEqual({ status: 'missing_bodyweight' });
  });
});

describe('rankUps', () => {
  test('returns only the steps that went up, overall first', async () => {
    await ready();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[60, 1]]], [SQUAT, [[100, 1]]]]);
    const before = await computeRanks(db);
    const after = await logWorkout(db, '2026-06-08T10:00:00Z', [[BENCH, [[100, 1]]], [SQUAT, [[90, 1]]]]).then(() =>
      computeRanks(db),
    );

    // bench 0.75 → 1.25 (Prata I → Ouro I); squat best stays 100 (Prata I); overall score 2 → 2.5 (Prata I → Prata II)
    expect(rankUps(before, after)).toEqual([
      { key: 'overall', name: 'Geral', from: 4, to: 5 },
      { key: 'bench', name: 'Supino', from: 4, to: 7 },
    ]);
  });

  test('includes the overall rank when it goes up', () => {
    const view = (overall: number, bench: number): RanksView => ({
      status: 'ok',
      overall: stepOf(overall),
      lifts: [{ key: 'bench', name: 'Supino', e1rm: 1, ratio: 1, score: bench, level: stepOf(bench), nextTargetKg: 1, nextLevelKg: 1 }],
      exercises: [],
    });
    expect(rankUps(view(1, 1), view(2, 2))).toEqual([
      { key: 'overall', name: 'Geral', from: 1, to: 4 },
      { key: 'bench', name: 'Supino', from: 1, to: 4 },
    ]);
    expect(rankUps(view(2, 2), view(1, 1))).toEqual([]);
  });

  test('counts the other exercises too, but a first time is not a rank-up unless it gets one', async () => {
    await ready();
    const before = await computeRanks(db);
    await logWorkout(db, '2026-06-01T10:00:00Z', [[FLYES, [[20, 1]]]]);
    const middle = await computeRanks(db);
    expect(rankUps(before, middle)).toEqual([{ key: FLYES, name: 'Dumbbell Flyes', from: 0, to: 7 }]);
    await logWorkout(db, '2026-06-08T10:00:00Z', [[FLYES, [[23, 1]]]]);
    expect(rankUps(middle, await computeRanks(db))).toEqual([{ key: FLYES, name: 'Dumbbell Flyes', from: 7, to: 8 }]);
  });

  test('nothing to compare when either view is missing data', () => {
    expect(rankUps({ status: 'missing_sex' }, { status: 'missing_sex' })).toEqual([]);
  });
});
