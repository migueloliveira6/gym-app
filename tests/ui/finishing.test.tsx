import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import type { ReactNode } from 'react';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { setBodyweight } from '@/db/repos/bodyweight';
import { setSetting } from '@/db/repos/settings';
import { getActiveWorkout } from '@/db/repos/workouts';

import HistoryScreen from '../../app/(tabs)/history';
import HomeScreen from '../../app/(tabs)/index';
import RanksScreen from '../../app/(tabs)/ranks';
import WorkoutScreen from '../../app/workout/[id]';
import { awake } from '../helpers/fakeKeepAwake';
import { resetFake } from '../helpers/fakeNotifications';
import { createSeededDb } from '../helpers/fixtures';

const ROUTES = { index: HomeScreen, history: HistoryScreen, ranks: RanksScreen, 'workout/[id]': WorkoutScreen };

async function render(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(ROUTES, { initialUrl, wrapper });
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

/** Opens Home, starts an empty workout and waits for its screen. */
async function startEmptyWorkout(): Promise<Db> {
  const db = await createSeededDb();
  await render(db, '/');
  await press('Treino vazio');
  await screen.findByRole('button', { name: 'Terminar treino' });
  return db;
}

beforeEach(() => {
  resetFake();
  awake.clear();
});

describe('active workout', () => {
  test('keeps the screen on while its screen is open, and lets it sleep after leaving', async () => {
    await startEmptyWorkout();
    expect(awake.size).toBe(1);

    await act(async () => router.back());
    await screen.findByRole('button', { name: 'Retomar treino' });
    expect(awake.size).toBe(0);
  });

  test('Back leaves the screen without discarding the workout: Home offers "Retomar treino"', async () => {
    const db = await startEmptyWorkout();
    await act(async () => router.back());

    expect(await screen.findByRole('button', { name: 'Retomar treino' })).toBeTruthy();
    expect(await getActiveWorkout(db)).not.toBeNull();
    await press('Retomar treino');
    expect(await screen.findByRole('button', { name: 'Terminar treino' })).toBeTruthy();
  });
});

describe('empty states have an action', () => {
  test('no routines: explains them, with the one "Nova rotina" button', async () => {
    await render(await createSeededDb(), '/');
    expect(await screen.findByText('Cria a tua primeira rotina')).toBeTruthy();
    expect(screen.getByText(/Guarda os exercícios, as séries e o descanso/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Nova rotina' })).toHaveLength(1);
  });

  test('no history: "Começar treino" goes to Início', async () => {
    await render(await createSeededDb(), '/history');
    await screen.findByText('Ainda não terminaste nenhum treino.');
    await press('Começar treino');
    expect(await screen.findByRole('button', { name: 'Treino vazio' })).toBeTruthy();
  });

  test('no ranked sets yet: says what counts, and "Começar treino" goes to Início', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 80);
    await setSetting(db, 'sex', 'male');
    await render(db, '/ranks');

    expect(await screen.findByText(/Ainda não tens séries que contem para os ranks/)).toBeTruthy();
    await press('Começar treino');
    expect(await screen.findByRole('button', { name: 'Treino vazio' })).toBeTruthy();
  });
});
