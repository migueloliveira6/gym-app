import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { latestBodyweight, listBodyweight, setBodyweight } from '@/db/repos/bodyweight';
import { getSetting, setSetting } from '@/db/repos/settings';
import { addExercise, addSet, completeSet, startWorkout } from '@/db/repos/workouts';
import { DEFAULT_REST_SECONDS, getDefaultRestSeconds } from '@/services/restTimer';

import RanksScreen from '../../app/(tabs)/ranks';
import ExerciseDetailScreen from '../../app/exercise/[id]';
import SettingsScreen from '../../app/settings';
import SummaryScreen from '../../app/summary';
import WorkoutScreen from '../../app/workout/[id]';
import { BENCH, createSeededDb, FLYES, logWorkout, PULLUPS } from '../helpers/fixtures';

const ROUTES = {
  '(tabs)/ranks': RanksScreen,
  settings: SettingsScreen,
  'exercise/[id]': ExerciseDetailScreen,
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

  test('shows the overall rank and each lift, with what is left for the next division', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 80);
    await setSetting(db, 'sex', 'male');
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[100, 1]]]]);
    await render(db, '/ranks');

    expect(await screen.findByLabelText('Rank geral: Ouro I')).toBeTruthy();
    expect(screen.getByLabelText('Supino: Ouro I')).toBeTruthy();
    expect(screen.getByText('1RM 100 kg')).toBeTruthy();
    expect(screen.getByText('faltam 13,4 kg para Ouro II')).toBeTruthy(); // a third of the way from 100 to 140
    expect(screen.getByLabelText('Agachamento: Sem rank')).toBeTruthy();
    expect(screen.getByLabelText('Supino: Ouro I, Agachamento: Sem rank, Peso morto: Sem rank, Press militar: Sem rank, Remada com barra: Sem rank')).toBeTruthy(); // the pentagon
    expect(screen.getByText('Bronze I a partir de 60 kg')).toBeTruthy(); // 0.75 × 80
    expect(screen.getByText(/Tabela aproximada/)).toBeTruthy();
    expect(screen.queryByText('Outros exercícios')).toBeNull(); // none done
  });

  test('lists the other exercises done with weight, and opens them', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 80);
    await setSetting(db, 'sex', 'male');
    await logWorkout(db, '2026-06-01T10:00:00Z', [[FLYES, [[23, 1]]], [PULLUPS, [[0, 10]]]]);
    await render(db, '/ranks');

    expect(await screen.findByText('Outros exercícios')).toBeTruthy();
    expect(screen.queryByLabelText(/^Pullups/)).toBeNull();
    expect(screen.queryByText(/Ainda não tens séries/)).toBeNull(); // there is something to see
    await press('Dumbbell Flyes: Ouro II');
    expect(await screen.findByLabelText('Rank: Ouro II')).toBeTruthy();
  });
});

describe('settings screen', () => {
  test('logs today\'s bodyweight, with a comma or a dot', async () => {
    const db = await createSeededDb();
    await render(db, '/settings');
    await fireEvent.changeText(await screen.findByLabelText('Peso corporal (kg)'), '80,5');
    await press('Registar hoje');

    await waitFor(async () => expect(await latestBodyweight(db)).toBe(80.5));
    expect(await screen.findByText('80,5 kg')).toBeTruthy();
  });

  test('the bodyweight field starts empty and shows the last weight as a hint', async () => {
    const db = await createSeededDb();
    await setBodyweight(db, '2026-06-01', 78.4);
    await render(db, '/settings');
    expect(await screen.findByText('78,4 kg')).toBeTruthy(); // the last entries
    const field = screen.getByLabelText('Peso corporal (kg)');
    expect(field.props).toMatchObject({ value: '', placeholder: '78,4' });

    // "Registar" with nothing written must not log the hint as today's weight.
    await press('Registar hoje');
    expect(await screen.findByText('O peso corporal tem de estar entre 20 e 400 kg.')).toBeTruthy();
    expect(await listBodyweight(db, 10)).toHaveLength(1);
  });

  test('refuses an impossible bodyweight with a message', async () => {
    const db = await createSeededDb();
    await render(db, '/settings');
    await fireEvent.changeText(await screen.findByLabelText('Peso corporal (kg)'), '500');
    await press('Registar hoje');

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
  /** Does one bench set in a new workout and finishes it, after an earlier 60 kg × 1 (Prata). */
  async function finishAfter(set: { weightKg: number; reps: number }, { ranks = true, others = [] as string[] } = {}) {
    const db = await createSeededDb();
    if (ranks) {
      await setBodyweight(db, '2026-06-01', 80);
      await setSetting(db, 'sex', 'male');
    }
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[60, 1]]]]);
    const id = await startWorkout(db, { name: 'Push', now: new Date().toISOString() });
    const weId = await addExercise(db, id, BENCH);
    await completeSet(db, await addSet(db, weId, set), new Date().toISOString());
    for (const exerciseId of others) {
      const other = await addExercise(db, id, exerciseId);
      await completeSet(db, await addSet(db, other, { weightKg: exerciseId === PULLUPS ? 0 : 20, reps: exerciseId === PULLUPS ? 10 : 15 }), new Date().toISOString());
    }

    const alert = jest.spyOn(Alert, 'alert');
    await render(db, `/workout/${id}`);
    await fireEvent.press((await screen.findAllByRole('button', { name: 'Terminar treino' }))[0]);
    const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
    await act(async () => buttons.find((b) => b.style === 'default')?.onPress?.());
    await screen.findByRole('button', { name: 'Voltar ao início' });
    return db;
  }

  test('a rank-up is the headline, and every exercise has its rank', async () => {
    await finishAfter({ weightKg: 100, reps: 1 }, { others: [FLYES, PULLUPS] }); // Ouro I
    expect(await screen.findByText('Subiste a')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Ouro I' })).toBeTruthy();
    expect(screen.getByText('Ranks deste treino')).toBeTruthy();
    expect(screen.getByLabelText('Rank geral: Ouro I')).toBeTruthy();
    expect(screen.getByLabelText('Barbell Bench Press - Medium Grip: Ouro I. Subiu de Prata I')).toBeTruthy();
    expect(screen.getByText('faltam 13,4 kg para Ouro II')).toBeTruthy();
    expect(screen.getByLabelText('Dumbbell Flyes: Sem rank')).toBeTruthy(); // 15 reps
    expect(screen.getByText('Sem séries de 1 a 12 reps')).toBeTruthy();
    expect(screen.getByLabelText('Pullups: não tem rank')).toBeTruthy();
    expect(screen.getByText('Peso corporal, não tem rank')).toBeTruthy();
  });

  test('without a rank-up the ranks are there all the same', async () => {
    await finishAfter({ weightKg: 55, reps: 1 });
    expect(await screen.findByLabelText('Barbell Bench Press - Medium Grip: Prata I')).toBeTruthy();
    expect(screen.getByText('Push terminado')).toBeTruthy();
  });

  test('without bodyweight it says so, and the ranks show up after setting it', async () => {
    const db = await finishAfter({ weightKg: 100, reps: 1 }, { ranks: false });
    await setSetting(db, 'sex', 'male');
    expect(await screen.findByText('Regista o teu peso corporal para veres os ranks.')).toBeTruthy();
    await press('Abrir definições');
    await fireEvent.changeText(await screen.findByLabelText('Peso corporal (kg)'), '80');
    await press('Registar hoje');
    await screen.findByText('80 kg');
    await press('Voltar');
    expect(await screen.findByLabelText('Barbell Bench Press - Medium Grip: Ouro I. Subiu de Prata I')).toBeTruthy();
  });

  test('without a rank-up, the records are the headline', async () => {
    await finishAfter({ weightKg: 100, reps: 1 }, { ranks: false });
    expect(await screen.findByText('2 recordes')).toBeTruthy();
    expect(screen.getByText('Peso máximo')).toBeTruthy();
    expect(screen.getByText('100 kg × 1')).toBeTruthy();
    expect(screen.getByText('1RM estimado')).toBeTruthy();
  });

  test('with neither, it just says the workout is done, with its numbers', async () => {
    await finishAfter({ weightKg: 50, reps: 2 }, { ranks: false });
    expect(await screen.findByText('Push terminado')).toBeTruthy();
    expect(screen.getByLabelText('100 kg de volume')).toBeTruthy();
    expect(screen.getByLabelText('1 série')).toBeTruthy();
    expect(screen.getByText('Nenhum recorde desta vez.')).toBeTruthy();
  });
});
