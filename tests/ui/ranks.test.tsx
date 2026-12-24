import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { latestBodyweight, setBodyweight } from '@/db/repos/bodyweight';
import { getSetting, setSetting } from '@/db/repos/settings';
import { addExercise, addSet, completeSet, startWorkout } from '@/db/repos/workouts';
import { DEFAULT_REST_SECONDS, getDefaultRestSeconds } from '@/services/restTimer';

import RanksScreen from '../../app/(tabs)/ranks';
import SettingsScreen from '../../app/settings';
import SummaryScreen from '../../app/summary';
import WorkoutScreen from '../../app/workout/[id]';
import { BENCH, createSeededDb, logWorkout } from '../helpers/fixtures';

const ROUTES = {
  '(tabs)/ranks': RanksScreen,
  settings: SettingsScreen,
  'workout/[id]': WorkoutScreen,
  summary: SummaryScreen,
};

async function render(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(ROUTES, { initialUrl, wrapper });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

afterEach(() => jest.restoreAllMocks());

describe('ranks tab', () => {
  test('without bodyweight says what is missing and opens the settings', async () => {
    const db = await createSeededDb();
    await setSetting(db, 'sex', 'male');
    await render(db, '/ranks');

    expect(await screen.findByText('Regista o teu peso corporal para veres os ranks.')).toBeTruthy();
    expect(screen.queryByLabelText(/^Supino: /)).toBeNull(); // neither the pentagon nor the lifts
    await press('Abrir definições');
    expect(await screen.findByLabelText('Peso corporal (kg)')).toBeTruthy();
  });

  test('without the table (sex) says so', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 80);
    await render(db, '/ranks');
    expect(await screen.findByText('Escolhe a tabela dos ranks (homens ou mulheres) nas definições.')).toBeTruthy();
  });

  test('shows the overall rank and each lift, with what is left for the next level', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 80);
    await setSetting(db, 'sex', 'male');
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]]]);
    await render(db, '/ranks');

    expect(await screen.findByLabelText('Rank geral: Ouro')).toBeTruthy();
    expect(screen.getByLabelText('Supino: Ouro')).toBeTruthy();
    expect(screen.getByText('1RM 100 kg')).toBeTruthy();
    expect(screen.getByText('faltam 40 kg para Platina')).toBeTruthy(); // 1.75 × 80 = 140
    expect(screen.getByLabelText('Agachamento: Sem rank')).toBeTruthy();
    expect(screen.getByLabelText('Supino: Ouro, Agachamento: Sem rank, Peso morto: Sem rank, Press militar: Sem rank, Remada com barra: Sem rank')).toBeTruthy(); // the pentagon
    expect(screen.getByText('Bronze a partir de 60 kg')).toBeTruthy(); // 0.75 × 80
    expect(screen.getByText(/Tabela aproximada/)).toBeTruthy();
  });
});

describe('settings screen', () => {
  test('logs today\'s bodyweight, with a comma or a dot', async () => {
    const db = await createSeededDb();
    await render(db, '/settings');
    await fireEvent.changeText(await screen.findByLabelText('Peso corporal (kg)'), '80,5');
    await press('Registar peso');

    await waitFor(async () => expect(await latestBodyweight(db)).toBe(80.5));
    expect(await screen.findByText('80,5 kg')).toBeTruthy();
  });

  test('refuses an impossible bodyweight with a message', async () => {
    const db = await createSeededDb();
    await render(db, '/settings');
    await fireEvent.changeText(await screen.findByLabelText('Peso corporal (kg)'), '500');
    await press('Registar peso');

    expect(await screen.findByText('O peso corporal tem de estar entre 20 e 400 kg.')).toBeTruthy();
    expect(await latestBodyweight(db)).toBeNull();
  });

  test('chooses the ranks table', async () => {
    const db = await createSeededDb();
    await render(db, '/settings');
    await fireEvent.press(await screen.findByRole('button', { name: 'Mulheres' }));
    await waitFor(async () => expect(await getSetting(db, 'sex')).toBe('female'));
  });

  test('changes the default rest', async () => {
    const db = await createSeededDb();
    await render(db, '/settings');
    await fireEvent.press(await screen.findByRole('button', { name: 'Mais descanso: por defeito' }));
    await waitFor(async () => expect(await getDefaultRestSeconds(db)).toBe(DEFAULT_REST_SECONDS + 15));
  });
});

describe('end-of-workout summary', () => {
  test('shows the rank-ups this workout brought', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 80);
    await setSetting(db, 'sex', 'male');
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[60, 1]]]]); // Prata
    const id = await startWorkout(db, { now: new Date().toISOString() });
    const weId = await addExercise(db, id, BENCH);
    await completeSet(db, await addSet(db, weId, { weightKg: 100, reps: 1 }), new Date().toISOString()); // Ouro

    const alert = jest.spyOn(Alert, 'alert');
    await render(db, `/workout/${id}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Terminar treino' }));
    const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
    await act(async () => buttons.find((b) => b.style === 'default')?.onPress?.());

    expect(await screen.findByText('Subidas de rank')).toBeTruthy();
    expect(screen.getByText('Supino: Prata → Ouro')).toBeTruthy();
    expect(screen.getByText('Geral: Prata → Ouro')).toBeTruthy();
  });
});
