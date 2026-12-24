import { renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { createRoutine } from '@/db/repos/routines';

import HomeScreen from '../../app/(tabs)/index';
import { BENCH, createSeededDb, daysAgo, FLYES, logWorkout, SQUAT, trainRoutine } from '../helpers/fixtures';

async function openHome(db: Db) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter({ index: HomeScreen }, { initialUrl: '/', wrapper });
}

const item = (exerciseId: string) => ({ exerciseId, targetSets: 1, targetReps: 5, restSeconds: 60 });

test.each([
  ['two, plus one too old to count', [1, 3, 200], '2 treinos em 12 semanas'],
  ['one', [3], '1 treino em 12 semanas'],
  ['only old ones', [200], 'Nenhum treino em 12 semanas'],
])('counts the workouts of the last 12 weeks: %s', async (_, days, title) => {
  const db = await createSeededDb();
  for (const n of [...days].reverse()) await logWorkout(db, daysAgo(n), [[SQUAT, [[100, 5]]]]);
  await openHome(db);
  expect(await screen.findByText(title)).toBeTruthy();
});

test('routines longest without training come first, never done last', async () => {
  const db = await createSeededDb();
  await createRoutine(db, { name: 'Abdominais', items: [item(FLYES)] });
  const legs = await createRoutine(db, { name: 'Pernas', items: [item(SQUAT)] });
  const push = await createRoutine(db, { name: 'Push', items: [item(BENCH), item(FLYES)] });
  await trainRoutine(db, legs, daysAgo(6));
  await trainRoutine(db, push, daysAgo(1));
  await openHome(db);

  const starts = await screen.findAllByRole('button', { name: /^Iniciar / });
  expect(starts.map((b) => b.props.accessibilityLabel)).toEqual(['Iniciar Pernas', 'Iniciar Push', 'Iniciar Abdominais']);
  expect(screen.getByText('Há 6 dias, 1 exercício')).toBeTruthy();
  expect(screen.getByText('Ontem, 2 exercícios')).toBeTruthy();
  expect(screen.getByText('Ainda não feita, 1 exercício')).toBeTruthy();
});

test('on the very first use it invites to create a routine or just train', async () => {
  await openHome(await createSeededDb());
  expect(await screen.findByText('Hoje é o primeiro dia')).toBeTruthy();
  expect(screen.getByText('Cria a tua primeira rotina')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Nova rotina' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Treino vazio' })).toBeTruthy();
});

test('with workouts but no routines, the days are still there', async () => {
  const db = await createSeededDb();
  await logWorkout(db, daysAgo(2), [[SQUAT, [[100, 5]]]]);
  await openHome(db);
  expect(await screen.findByText('1 treino em 12 semanas')).toBeTruthy();
  expect(screen.getByText('Cria a tua primeira rotina')).toBeTruthy();
});
