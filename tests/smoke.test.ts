import { render, screen } from '@testing-library/react-native';
import { createElement } from 'react';

import HomeScreen from '../app/(tabs)/index';
import HistoryScreen from '../app/(tabs)/history';
import ExercisesScreen from '../app/(tabs)/exercises';
import RanksScreen from '../app/(tabs)/ranks';

test.each([
  ['Início', HomeScreen],
  ['Histórico', HistoryScreen],
  ['Exercícios', ExercisesScreen],
  ['Ranks', RanksScreen],
])('tab screen "%s" renders its title', async (title, Screen) => {
  await render(createElement(Screen));
  expect(screen.getByText(title)).toBeTruthy();
});
