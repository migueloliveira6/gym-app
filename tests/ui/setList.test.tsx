import { render } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import type { ActiveExercise } from '@/db/repos/workouts';
import { SetList } from '@/ui/workout/SetList';

const exercise = (name: string): ActiveExercise => ({
  id: name,
  exerciseId: name,
  exerciseName: name,
  muscleGroup: 'chest',
  equipment: 'barbell',
  position: 0,
  note: null,
  restSeconds: null,
  targetReps: null,
  sets: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${name}-${n}`, position: n, weightKg: 100, reps: 5, isWarmup: false, completedAt: null })),
});

test('going to another exercise shows its list from the set to do, not where the last one was', async () => {
  const scrollTo = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
  const list = (name: string, set: number) => (
    <SetList exercise={exercise(name)} previous={[]} selectedId={`${name}-${set}`} onSelect={() => {}} />
  );
  const { rerender } = await render(list('Agachamento', 5));
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 3 * 48, animated: false });

  await rerender(list('Supino', 1));
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
});
