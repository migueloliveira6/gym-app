import { deleteCoachPlan, latestCoachPlan, listCoachPlans, saveCoachPlan } from '@/db/repos/coachPlans';

import { samplePlan } from '../helpers/coachPlan';
import { createMemoryDb } from '../helpers/memoryDb';

const older = samplePlan({ id: 'old', createdAt: '2026-06-01T10:00:00.000Z' });
const newer = samplePlan({ id: 'new', createdAt: '2026-07-01T10:00:00.000Z', targets: null });

test('without plans the latest is null and the list is empty', async () => {
  const db = await createMemoryDb();
  expect(await latestCoachPlan(db)).toBeNull();
  expect(await listCoachPlans(db)).toEqual([]);
});

test('a saved plan comes back as it was, the newest first', async () => {
  const db = await createMemoryDb();
  await saveCoachPlan(db, newer);
  await saveCoachPlan(db, older);
  expect(await latestCoachPlan(db)).toEqual(newer);
  expect(await listCoachPlans(db)).toEqual([newer, older]);
});

test('saving a plan again replaces it instead of adding another', async () => {
  const db = await createMemoryDb();
  await saveCoachPlan(db, older);
  const changed = { ...older, training: { ...older.training, variant: 2 } };
  await saveCoachPlan(db, changed);
  expect(await listCoachPlans(db)).toEqual([changed]);
});

test('deleting a plan leaves the others', async () => {
  const db = await createMemoryDb();
  await saveCoachPlan(db, older);
  await saveCoachPlan(db, newer);
  await deleteCoachPlan(db, 'new');
  expect(await latestCoachPlan(db)).toEqual(older);
});
