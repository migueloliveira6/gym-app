import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { startWorkout } from '@/db/repos/workouts';

import TabsLayout from '../../app/(tabs)/_layout';
import ExercisesScreen from '../../app/(tabs)/exercises';
import HistoryScreen from '../../app/(tabs)/history';
import HomeScreen from '../../app/(tabs)/index';
import RanksScreen from '../../app/(tabs)/ranks';
import WorkoutScreen from '../../app/workout/[id]';
import { createSeededDb } from '../helpers/fixtures';

async function render(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(
    {
      '(tabs)/_layout': TabsLayout,
      '(tabs)/index': HomeScreen,
      '(tabs)/history': HistoryScreen,
      '(tabs)/exercises': ExercisesScreen,
      '(tabs)/ranks': RanksScreen,
      'workout/[id]': WorkoutScreen,
    },
    { initialUrl, wrapper },
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });
const selected = () =>
  ['Início', 'Histórico', 'Exercícios', 'Ranks'].filter((name) => tab(name).props.accessibilityState.selected);

test('the dock opens each tab and marks the current one', async () => {
  await render(await createSeededDb(), '/');
  await screen.findByRole('button', { name: 'Treino vazio' });
  expect(selected()).toEqual(['Início']);

  await fireEvent.press(tab('Histórico'));
  expect(await screen.findByText('Ainda não terminaste nenhum treino.')).toBeTruthy();
  expect(selected()).toEqual(['Histórico']);

  await fireEvent.press(tab('Exercícios'));
  expect(await screen.findByRole('button', { name: 'Barbell Squat' })).toBeTruthy();
  expect(selected()).toEqual(['Exercícios']);

  await fireEvent.press(tab('Ranks'));
  expect(await screen.findByText('Regista o teu peso corporal para veres os ranks.')).toBeTruthy();
  expect(selected()).toEqual(['Ranks']);
});

test.each(['/', '/history', '/exercises', '/ranks'])('with an active workout, %s offers to resume it', async (url) => {
  const db = await createSeededDb();
  await startWorkout(db, { name: 'Push', now: new Date(Date.now() - 400_000).toISOString() });
  await render(db, url);
  expect(await screen.findByText(/^Push em curso, 6:4\d$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retomar treino' }));
  expect(await screen.findByRole('button', { name: 'Terminar treino' })).toBeTruthy();
});

test('without an active workout there is nothing to resume', async () => {
  await render(await createSeededDb(), '/history');
  await screen.findByText('Ainda não terminaste nenhum treino.');
  expect(screen.queryByRole('button', { name: 'Retomar treino' })).toBeNull();
});
