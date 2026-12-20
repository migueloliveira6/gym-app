import seedJson from '../../assets/exercises.json';

import type { Db } from '@/db/Db';
import {
  archiveExercise,
  createExercise,
  getExercise,
  listExercises,
  RANKED_SEED_IDS,
  seedExercises,
  setRankedKey,
  type SeedExercise,
} from '@/db/repos/exercises';
import { RANKED_KEYS } from '@/domain/standards';

import { createMemoryDb } from '../helpers/memoryDb';

const SEED = seedJson as SeedExercise[];

const small: SeedExercise[] = [
  { id: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Barbell Bench Press - Medium Grip', muscleGroup: 'chest', equipment: 'barbell' },
  { id: 'Barbell_Squat', name: 'Barbell Squat', muscleGroup: 'quadriceps', equipment: 'barbell' },
  { id: 'Dumbbell_Flyes', name: 'Dumbbell Flyes', muscleGroup: 'chest', equipment: 'dumbbell' },
  { id: 'Pullups', name: 'Pullups', muscleGroup: 'lats', equipment: 'body only' },
];

const countRows = async (db: Db) => (await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM exercises'))?.n;

describe('seedExercises', () => {
  test('seeding twice gives the same number of rows', async () => {
    const db = await createMemoryDb();
    await seedExercises(db, SEED);
    const first = await countRows(db);
    await seedExercises(db, SEED);
    expect(first).toBe(SEED.length);
    expect(await countRows(db)).toBe(first);
  });

  test('every RANKED_SEED_IDS value exists in the JSON and gets its rankedKey', async () => {
    const db = await createMemoryDb();
    await seedExercises(db, SEED);
    const all = await listExercises(db);
    for (const key of RANKED_KEYS) {
      const id = RANKED_SEED_IDS[key];
      expect(SEED.some((e) => e.id === id)).toBe(true);
      expect(all.find((e) => e.id === id)?.rankedKey).toBe(key);
    }
  });

  test('seeded exercises are not custom and not archived', async () => {
    const db = await createMemoryDb();
    await seedExercises(db, small);
    const [first] = await listExercises(db);
    expect(first).toMatchObject({ isCustom: false, archived: false });
  });

  test('seeding again does not undo a ranked link the user removed', async () => {
    const db = await createMemoryDb();
    await seedExercises(db, small);
    await setRankedKey(db, RANKED_SEED_IDS.bench, null);
    await seedExercises(db, small);
    const bench = (await listExercises(db)).find((e) => e.id === RANKED_SEED_IDS.bench);
    expect(bench?.rankedKey).toBeNull();
  });
});

describe('listExercises', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createMemoryDb();
    await seedExercises(db, small);
  });

  test('lists by name', async () => {
    expect((await listExercises(db)).map((e) => e.name)).toEqual([
      'Barbell Bench Press - Medium Grip',
      'Barbell Squat',
      'Dumbbell Flyes',
      'Pullups',
    ]);
  });

  test('search ignores case', async () => {
    expect((await listExercises(db, { query: 'BENCH' })).map((e) => e.id)).toEqual([RANKED_SEED_IDS.bench]);
  });

  test('search ignores accents', async () => {
    await createExercise(db, { name: 'Elevação lateral', muscleGroup: 'shoulders' });
    expect((await listExercises(db, { query: 'elevacao' })).map((e) => e.name)).toEqual(['Elevação lateral']);
  });

  test('filters by muscle group and equipment', async () => {
    expect((await listExercises(db, { muscleGroup: 'chest' })).map((e) => e.id)).toEqual([
      'Barbell_Bench_Press_-_Medium_Grip',
      'Dumbbell_Flyes',
    ]);
    expect((await listExercises(db, { muscleGroup: 'chest', equipment: 'dumbbell' })).map((e) => e.id)).toEqual([
      'Dumbbell_Flyes',
    ]);
  });

  test('an archived exercise is hidden by default and shown with includeArchived', async () => {
    await archiveExercise(db, 'Pullups');
    expect((await listExercises(db)).some((e) => e.id === 'Pullups')).toBe(false);
    const withArchived = await listExercises(db, { includeArchived: true });
    expect(withArchived.find((e) => e.id === 'Pullups')?.archived).toBe(true);
  });
});

describe('createExercise', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createMemoryDb();
    await seedExercises(db, small);
  });

  test('creates a custom exercise that shows up in the list', async () => {
    const created = await createExercise(db, { name: '  Hip thrust na máquina ', muscleGroup: 'glutes', equipment: 'machine' });
    expect(created).toMatchObject({
      name: 'Hip thrust na máquina',
      muscleGroup: 'glutes',
      equipment: 'machine',
      isCustom: true,
      rankedKey: null,
      archived: false,
    });
    expect(await listExercises(db)).toContainEqual(created);
  });

  test('can link the new exercise to a ranked lift', async () => {
    const created = await createExercise(db, { name: 'Agachamento na Smith', muscleGroup: 'quadriceps', rankedKey: 'squat' });
    expect(created.rankedKey).toBe('squat');
  });

  test('a name already taken, in any case, throws exercise_name_taken', async () => {
    await expect(createExercise(db, { name: 'barbell SQUAT', muscleGroup: 'quadriceps' })).rejects.toThrow(
      'exercise_name_taken',
    );
  });

  test('an empty name throws invalid_name', async () => {
    await expect(createExercise(db, { name: '   ', muscleGroup: 'chest' })).rejects.toThrow('invalid_name');
  });

  test('the name of an archived exercise can be used again', async () => {
    await archiveExercise(db, 'Pullups');
    await expect(createExercise(db, { name: 'Pullups', muscleGroup: 'lats' })).resolves.toMatchObject({ isCustom: true });
  });
});

describe('setRankedKey', () => {
  test('links and unlinks an exercise', async () => {
    const db = await createMemoryDb();
    await seedExercises(db, small);
    await setRankedKey(db, 'Dumbbell_Flyes', 'bench');
    expect((await listExercises(db, { query: 'flyes' }))[0].rankedKey).toBe('bench');
    await setRankedKey(db, 'Dumbbell_Flyes', null);
    expect((await listExercises(db, { query: 'flyes' }))[0].rankedKey).toBeNull();
  });
});

describe('getExercise', () => {
  test('finds one exercise by id, archived or not; null if unknown', async () => {
    const db = await createMemoryDb();
    await seedExercises(db, small);
    await archiveExercise(db, 'Pullups');

    expect(await getExercise(db, 'Barbell_Squat')).toMatchObject({ name: 'Barbell Squat', archived: false });
    expect(await getExercise(db, 'Pullups')).toMatchObject({ archived: true });
    expect(await getExercise(db, 'nope')).toBeNull();
  });
});
