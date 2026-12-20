import { renderRouter, screen } from 'expo-router/testing-library';
import { createElement, type ReactNode } from 'react';

import { DbProvider } from '@/db/DbContext';

import ExercisesScreen from '../app/(tabs)/exercises';
import HistoryScreen from '../app/(tabs)/history';
import HomeScreen from '../app/(tabs)/index';
import RanksScreen from '../app/(tabs)/ranks';
import { createMemoryDb } from './helpers/memoryDb';

test.each([
  ['/', 'Início'],
  ['/history', 'Histórico'],
  ['/exercises', 'Exercícios'],
  ['/ranks', 'Ranks'],
])('tab %s renders its title', async (url, title) => {
  const db = await createMemoryDb();
  const wrapper = ({ children }: { children: ReactNode }) => createElement(DbProvider, { db, children });
  await renderRouter(
    { index: HomeScreen, history: HistoryScreen, exercises: ExercisesScreen, ranks: RanksScreen },
    { initialUrl: url, wrapper },
  );
  expect(await screen.findByRole('header', { name: title })).toBeTruthy();
});
