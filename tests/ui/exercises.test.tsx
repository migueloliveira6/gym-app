import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { seedExercises, type SeedExercise } from '@/db/repos/exercises';

import ExercisesScreen from '../../app/(tabs)/exercises';
import NewExerciseScreen from '../../app/exercise/new';
import { daysAgo, logWorkout } from '../helpers/fixtures';
import { createMemoryDb } from '../helpers/memoryDb';

const small: SeedExercise[] = [
  { id: 'Barbell_Squat', name: 'Barbell Squat', muscleGroup: 'quadriceps', equipment: 'barbell' },
  { id: 'Dumbbell_Flyes', name: 'Dumbbell Flyes', muscleGroup: 'chest', equipment: 'dumbbell' },
  { id: 'Pushups', name: 'Pushups', muscleGroup: 'chest', equipment: 'body only' },
];

async function openLibrary(ready?: Db): Promise<Db> {
  const db = ready ?? (await createMemoryDb());
  if (!ready) await seedExercises(db, small);
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(
    { exercises: ExercisesScreen, 'exercise/new': NewExerciseScreen },
    { initialUrl: '/exercises', wrapper },
  );
  await screen.findByText('Barbell Squat');
  return db;
}

test('the list shows the seeded exercises with muscle and equipment in Portuguese', async () => {
  await openLibrary();
  expect(screen.getByText('Dumbbell Flyes')).toBeTruthy();
  expect(screen.getByText('Pushups')).toBeTruthy();
  expect(screen.getByText('Quadríceps, Barra')).toBeTruthy();
});

test('typing in the search filters the list', async () => {
  await openLibrary();
  await fireEvent.changeText(screen.getByLabelText('Pesquisar exercícios'), 'FLY');
  await waitFor(() => expect(screen.queryByText('Barbell Squat')).toBeNull());
  expect(screen.getByText('Dumbbell Flyes')).toBeTruthy();
  expect(screen.queryByText('Pushups')).toBeNull();
});

test('a muscle filter keeps only that muscle', async () => {
  await openLibrary();
  await fireEvent.press(screen.getByRole('button', { name: 'Filtros' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Peito' }));
  await waitFor(() => expect(screen.queryByText('Barbell Squat')).toBeNull());
  expect(screen.getByText('Dumbbell Flyes')).toBeTruthy();
  expect(screen.getByText('Pushups')).toBeTruthy();
});

test('the top and the filter button say which filters are on', async () => {
  await openLibrary();
  expect(screen.getByText('Todos')).toBeTruthy();
  expect(screen.getByText('3 exercícios, todo o equipamento')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Filtros' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Peito' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Halteres' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Ver 1 exercício' }));

  expect(screen.getByRole('button', { name: 'Filtros: Peito, Halteres' })).toBeTruthy();
  expect(screen.getByText('1 exercício, Halteres')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Filtros: Peito, Halteres' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Limpar filtros' }));
  expect(await screen.findByText('Barbell Squat')).toBeTruthy();
});

test('each exercise shows its best estimated 1RM', async () => {
  const db = await openLibrary();
  expect(screen.queryByText(/ kg$/)).toBeNull();
  await logWorkout(db, daysAgo(2), [['Barbell_Squat', [[100, 5], [110, 1]]]]);
  await fireEvent.press(screen.getByRole('button', { name: 'Novo exercício' }));
  await screen.findByLabelText('Nome');
  await act(async () => router.back());
  expect(await screen.findByText('116,7 kg')).toBeTruthy();
});

test('the exercises already done come first, the latest on top, with what was done', async () => {
  const db = await createMemoryDb();
  await seedExercises(db, small);
  await logWorkout(db, daysAgo(9), [['Pushups', [[0, 20]]]]);
  await logWorkout(db, daysAgo(2), [['Dumbbell_Flyes', [[12.5, 10], [15, 8]]]]);
  await openLibrary(db);

  expect(await screen.findByText('Já fizeste')).toBeTruthy();
  expect(screen.getByText('Todos os outros')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /^(Barbell Squat|Dumbbell Flyes|Pushups)$/ }).map((row) => row.props.accessibilityLabel)).toEqual([
    'Dumbbell Flyes',
    'Pushups',
    'Barbell Squat',
  ]);
  expect(screen.getByText('Última vez: há 2 dias, 15 kg × 8')).toBeTruthy();
  expect(screen.getByText('Última vez: há 9 dias, 20 reps')).toBeTruthy();

  // Nothing left to tell apart: no second title.
  await fireEvent.changeText(screen.getByLabelText('Pesquisar exercícios'), 'fly');
  await waitFor(() => expect(screen.queryByText('Todos os outros')).toBeNull());
  expect(screen.getByText('Já fizeste')).toBeTruthy();
});

test('with nothing done yet the list has no titles', async () => {
  await openLibrary();
  expect(screen.queryByText('Já fizeste')).toBeNull();
  expect(screen.queryByText('Todos os outros')).toBeNull();
});

test('creating a custom exercise makes it appear in the list', async () => {
  await openLibrary();
  await fireEvent.press(screen.getByRole('button', { name: 'Novo exercício' }));
  await fireEvent.changeText(await screen.findByLabelText('Nome'), 'Hip thrust');
  await fireEvent.press(screen.getByRole('button', { name: 'Glúteos' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
  expect(await screen.findByText('Hip thrust')).toBeTruthy();
  expect(screen.getByText('Barbell Squat')).toBeTruthy();
});

test('a taken name shows an error and stays on the form', async () => {
  await openLibrary();
  await fireEvent.press(screen.getByRole('button', { name: 'Novo exercício' }));
  await fireEvent.changeText(await screen.findByLabelText('Nome'), 'barbell squat');
  await fireEvent.press(screen.getByRole('button', { name: 'Quadríceps' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
  expect(await screen.findByText('Já existe um exercício com esse nome.')).toBeTruthy();
});

test('saving without a muscle asks for one', async () => {
  await openLibrary();
  await fireEvent.press(screen.getByRole('button', { name: 'Novo exercício' }));
  await fireEvent.changeText(await screen.findByLabelText('Nome'), 'Hip thrust');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
  expect(await screen.findByText('Escolhe o músculo principal.')).toBeTruthy();
});
