import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { setBodyweight } from '@/db/repos/bodyweight';
import { listExercises } from '@/db/repos/exercises';
import { setSetting } from '@/db/repos/settings';
import { getWorkoutDetail, listWorkouts } from '@/db/repos/history';
import { addExercise, addSet, completeSet, finishWorkout, startWorkout } from '@/db/repos/workouts';

import HistoryScreen from '../../app/(tabs)/history';
import ExercisesScreen from '../../app/(tabs)/exercises';
import ExerciseDetailScreen from '../../app/exercise/[id]';
import WorkoutDetailScreen from '../../app/history/[id]';
import { BENCH, createSeededDb, FLYES, PULLUPS, SQUAT } from '../helpers/fixtures';

const ROUTES = {
  '(tabs)/history': HistoryScreen,
  '(tabs)/exercises': ExercisesScreen,
  'history/[id]': WorkoutDetailScreen,
  'exercise/[id]': ExerciseDetailScreen,
};

async function render(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(ROUTES, { initialUrl, wrapper });
}

/** Logs and finishes a workout; each set is [kg, reps]. */
async function logWorkout(db: Db, startedAt: string, name: string, exerciseId: string, sets: [number, number][]) {
  const id = await startWorkout(db, { name, now: startedAt });
  const weId = await addExercise(db, id, exerciseId);
  for (const [i, [weightKg, reps]] of sets.entries()) {
    const setId = await addSet(db, weId, { weightKg, reps });
    await completeSet(db, setId, new Date(Date.parse(startedAt) + (i + 1) * 60_000).toISOString());
  }
  await finishWorkout(db, id, new Date(Date.parse(startedAt) + 3_600_000).toISOString());
  return id;
}

async function answerAlert(alert: jest.SpyInstance, style: AlertButton['style']) {
  const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((b) => b.style === style)?.onPress?.());
}

afterEach(() => jest.restoreAllMocks());

describe('history tab', () => {
  test('lists finished workouts, newest first, with the Lisbon date', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', 'Pernas', SQUAT, [[100, 5]]);
    await logWorkout(db, '2026-06-15T23:30:00Z', 'Push A', BENCH, [[80, 5]]);
    await render(db, '/history');

    const items = await screen.findAllByRole('button', { name: /^(Push A|Pernas), / });
    expect(items.map((i) => i.props.accessibilityLabel)).toEqual(['Push A, 16 jun 2026', 'Pernas, 1 jun 2026']);
  });

  test('the top shows the latest month and older months have their own heading', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2025-05-20T10:00:00Z', 'Pernas', SQUAT, [[100, 5]]);
    await logWorkout(db, '2025-06-01T10:00:00Z', 'Pernas', SQUAT, [[1000, 5]]);
    await logWorkout(db, '2025-06-15T23:30:00Z', 'Push A', BENCH, [[80, 5]]);
    await render(db, '/history');

    expect(await screen.findByText('Junho 2025')).toBeTruthy(); // not the current year
    expect(screen.getByText('2 treinos, 5 400 kg')).toBeTruthy();
    expect(screen.getByText('Maio 2025')).toBeTruthy();
    expect(screen.getByText('1 treino, 500 kg')).toBeTruthy();
    expect(screen.getByText('1 h, 400 kg, 1 série')).toBeTruthy();
    expect(screen.getByText('16')).toBeTruthy(); // the day in Lisbon, a Monday
    expect(screen.getByText('seg')).toBeTruthy();
  });

  test('with no workouts says so', async () => {
    await render(await createSeededDb(), '/history');
    expect(await screen.findByText('Ainda não terminaste nenhum treino.')).toBeTruthy();
  });
});

describe('workout detail', () => {
  test('shows the sets of each exercise', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', 'Pernas', SQUAT, [[100, 5], [102.5, 3]]);
    await render(db, '/history');
    await fireEvent.press(await screen.findByRole('button', { name: 'Pernas, 1 jun 2026' }));

    expect(await screen.findByText('Barbell Squat')).toBeTruthy();
    expect(screen.getByText('100 kg × 5')).toBeTruthy();
    expect(screen.getByText('102,5 kg × 3')).toBeTruthy();
    expect(screen.getByLabelText('807,5 kg de volume')).toBeTruthy();
    expect(screen.getByLabelText('2 séries')).toBeTruthy();
  });

  test('a set can be corrected, and the history follows', async () => {
    const db = await createSeededDb();
    const id = await logWorkout(db, '2026-06-01T10:00:00Z', 'Pernas', SQUAT, [[100, 5]]);
    await render(db, `/history/${id}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Mais opções' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar' }));
    await fireEvent.changeText(screen.getByLabelText('kg, série 1, Barbell Squat'), '110');

    await waitFor(async () => expect((await getWorkoutDetail(db, id))!.exercises[0].sets[0].weightKg).toBe(110));
    expect((await listWorkouts(db))[0].volumeKg).toBe(550);
    await fireEvent.press(screen.getByRole('button', { name: 'Concluído' }));
    expect(await screen.findByText('110 kg × 5')).toBeTruthy();
  });

  test('deleting asks first, then removes the workout and goes back to the list', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', 'Pernas', SQUAT, [[100, 5]]);
    const alert = jest.spyOn(Alert, 'alert');
    await render(db, '/history');
    await fireEvent.press(await screen.findByRole('button', { name: 'Pernas, 1 jun 2026' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Mais opções' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Apagar treino' }));

    expect(alert).toHaveBeenCalledWith('Apagar treino?', expect.any(String), expect.any(Array));
    expect(await listWorkouts(db)).toHaveLength(1); // nothing deleted before confirming
    await answerAlert(alert, 'destructive');

    expect(await screen.findByText('Ainda não terminaste nenhum treino.')).toBeTruthy();
    expect(await listWorkouts(db)).toEqual([]);
  });
});

describe('exercise detail', () => {
  test('shows the best marks with their dates, the chart and past sessions', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', 'Push A', BENCH, [[80, 5], [80, 5]]);
    await logWorkout(db, '2026-06-08T10:00:00Z', 'Push A', BENCH, [[85, 3]]);
    await render(db, `/exercise/${BENCH}`);

    expect(await screen.findByText('Barbell Bench Press - Medium Grip')).toBeTruthy();
    expect(screen.getByText('85 kg × 3')).toBeTruthy(); // heaviest
    expect(screen.getByText('93,5 kg')).toBeTruthy(); // best e1RM, 85 × 3
    expect(screen.getAllByText('8 jun 2026').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Gráfico do 1RM estimado, 2 sessões')).toBeTruthy();
    expect(screen.getByText('80 × 5, 80 × 5')).toBeTruthy();
  });

  describe('rank', () => {
    async function ready() {
      const db = await createSeededDb();
      await setBodyweight(db, '2026-06-01', 80);
      await setSetting(db, 'sex', 'male');
      return db;
    }

    test('one of the five lifts shows its rank and what is missing for the next one', async () => {
      const db = await ready();
      await logWorkout(db, '2026-06-01T10:00:00Z', 'Push A', BENCH, [[100, 1]]);
      await render(db, `/exercise/${BENCH}`);
      expect(await screen.findByLabelText('Rank de Supino: Ouro I')).toBeTruthy();
      expect(screen.getByText('Faltam 13,4 kg de 1RM para Ouro II e 40 kg para Platina.')).toBeTruthy();
    });

    test('so does any other exercise done with weight; with dumbbells it says which weight counts', async () => {
      const db = await ready();
      await logWorkout(db, '2026-06-01T10:00:00Z', 'Push A', FLYES, [[23, 1]]);
      await render(db, `/exercise/${FLYES}`);
      expect(await screen.findByLabelText('Rank: Ouro II')).toBeTruthy();
      expect(screen.getByText('Com halteres, conta o peso de um só.')).toBeTruthy();
    });

    test('before the first set it says where the ranks start', async () => {
      await render(await ready(), `/exercise/${FLYES}`);
      expect(await screen.findByLabelText('Rank: Sem rank')).toBeTruthy();
      expect(screen.getByText('Bronze I a partir de 8 kg de 1RM.')).toBeTruthy();
    });

    test('without bodyweight it says so and opens the settings; a bodyweight exercise has no rank at all', async () => {
      const db = await createSeededDb();
      await render(db, `/exercise/${FLYES}`);
      expect(await screen.findByText('Regista o teu peso corporal para veres os ranks.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Abrir definições' })).toBeTruthy();

      await render(db, `/exercise/${PULLUPS}`);
      expect(await screen.findByText('Pullups')).toBeTruthy();
      expect(screen.queryByText(/ranks/)).toBeNull();
    });
  });

  test('an exercise never done says so', async () => {
    await render(await createSeededDb(), `/exercise/${SQUAT}`);
    expect(await screen.findByText('Ainda não fizeste este exercício.')).toBeTruthy();
  });

  test('is opened from the library', async () => {
    await render(await createSeededDb(), '/exercises');
    await fireEvent.press(await screen.findByRole('button', { name: 'Barbell Squat' }));
    expect(await screen.findByText('Ainda não fizeste este exercício.')).toBeTruthy();
  });

  test('archiving asks first and keeps the history', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', 'Pernas', SQUAT, [[100, 5]]);
    const alert = jest.spyOn(Alert, 'alert');
    await render(db, `/exercise/${SQUAT}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Mais opções' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Arquivar exercício' }));
    await answerAlert(alert, 'destructive');

    await waitFor(async () => expect((await listExercises(db)).map((e) => e.id)).not.toContain(SQUAT));
    expect(await listWorkouts(db)).toHaveLength(1);
    expect(await screen.findByText(/Arquivado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mais opções' })).toBeNull(); // nothing left to do with it
  });

  test('one session is enough for the chart, and a set over 12 reps draws none', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', 'Push A', BENCH, [[80, 5]]);
    await logWorkout(db, '2026-06-02T10:00:00Z', 'Pernas', SQUAT, [[60, 20]]);
    await render(db, `/exercise/${BENCH}`);
    expect(await screen.findByLabelText('Gráfico do 1RM estimado, 1 sessão')).toBeTruthy();
    screen.unmount();
    await render(db, `/exercise/${SQUAT}`);
    expect(await screen.findByText('60 kg × 20')).toBeTruthy();
    expect(screen.queryByLabelText(/^Gráfico/)).toBeNull();
  });
});
