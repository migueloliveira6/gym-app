import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { seedExercises, type SeedExercise } from '@/db/repos/exercises';

import ExercisesScreen from '../../app/(tabs)/exercises';
import NewExerciseScreen from '../../app/exercise/new';
import { createMemoryDb } from '../helpers/memoryDb';

const small: SeedExercise[] = [
  { id: 'Barbell_Squat', name: 'Barbell Squat', muscleGroup: 'quadriceps', equipment: 'barbell' },
  { id: 'Dumbbell_Flyes', name: 'Dumbbell Flyes', muscleGroup: 'chest', equipment: 'dumbbell' },
  { id: 'Pushups', name: 'Pushups', muscleGroup: 'chest', equipment: 'body only' },
];

async function openLibrary(): Promise<Db> {
  const db = await createMemoryDb();
  await seedExercises(db, small);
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
  expect(screen.getByText('Quadríceps · Barra')).toBeTruthy();
});

test('typing in the search filters the list', async () => {
  await openLibrary();
  await fireEvent.changeText(screen.getByPlaceholderText('Pesquisar exercícios'), 'FLY');
  await waitFor(() => expect(screen.queryByText('Barbell Squat')).toBeNull());
  expect(screen.getByText('Dumbbell Flyes')).toBeTruthy();
  expect(screen.queryByText('Pushups')).toBeNull();
});

test('a muscle filter keeps only that muscle', async () => {
  await openLibrary();
  await fireEvent.press(screen.getByRole('button', { name: 'Peito' }));
  await waitFor(() => expect(screen.queryByText('Barbell Squat')).toBeNull());
  expect(screen.getByText('Dumbbell Flyes')).toBeTruthy();
  expect(screen.getByText('Pushups')).toBeTruthy();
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
