import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { createRoutine } from '@/db/repos/routines';
import * as workoutsRepo from '@/db/repos/workouts';
import { getActiveWorkout, startWorkout } from '@/db/repos/workouts';
import { startRest } from '@/services/restTimer';

import HomeScreen from '../../app/(tabs)/index';
import SummaryScreen from '../../app/summary';
import WorkoutScreen from '../../app/workout/[id]';
import { createSeededDb, PULLUPS, SQUAT } from '../helpers/fixtures';
import { fake, resetFake } from '../helpers/fakeNotifications';

const ROUTES = { index: HomeScreen, 'workout/[id]': WorkoutScreen, summary: SummaryScreen };

async function render(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(ROUTES, { initialUrl, wrapper });
}

/** Starts a workout from a routine with `exerciseId` x 2 sets and opens its screen. */
async function openWorkout(exerciseId = SQUAT): Promise<Db> {
  const db = await createSeededDb();
  const routineId = await createRoutine(db, {
    name: 'Pernas',
    items: [{ exerciseId, targetSets: 2, targetReps: 5, restSeconds: 180 }],
  });
  const id = await startWorkout(db, { routineId, now: new Date().toISOString() });
  await render(db, `/workout/${id}`);
  await screen.findByText(exerciseId === SQUAT ? 'Barbell Squat' : 'Pullups');
  return db;
}

const firstSet = async (db: Db) => (await getActiveWorkout(db))!.exercises[0].sets[0];
const type = async (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

/** Presses the button of the last Alert.alert call whose style matches. */
async function answerAlert(alert: jest.SpyInstance, style: AlertButton['style']) {
  const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((b) => b.style === style)?.onPress?.());
}

afterEach(() => jest.restoreAllMocks());

describe('active workout screen', () => {
  test('tapping ✓ on a set calls completeSet and saves the set as done', async () => {
    const db = await openWorkout();
    const completeSet = jest.spyOn(workoutsRepo, 'completeSet');
    await type('kg, série 1, Barbell Squat', '100');
    await type('Reps, série 1, Barbell Squat', '5');
    await press('Concluir série 1, Barbell Squat');

    await waitFor(() => expect(completeSet).toHaveBeenCalledTimes(1));
    await waitFor(async () => expect((await firstSet(db)).completedAt).not.toBeNull());
    expect(await firstSet(db)).toMatchObject({ weightKg: 100, reps: 5 });
    expect(await screen.findByRole('button', { name: 'Desfazer série 1, Barbell Squat' })).toBeTruthy();
  });

  test.each([
    ['empty', ''],
    ['zero', '0'],
  ])('✓ with %s reps does not save the set and flags the reps field', async (_label, reps) => {
    const db = await openWorkout();
    const completeSet = jest.spyOn(workoutsRepo, 'completeSet');
    await type('kg, série 1, Barbell Squat', '100');
    await type('Reps, série 1, Barbell Squat', reps);
    await press('Concluir série 1, Barbell Squat');

    expect(await screen.findByLabelText('Reps, série 1, Barbell Squat (em falta)')).toBeTruthy();
    expect(completeSet).not.toHaveBeenCalled();
    expect((await firstSet(db)).completedAt).toBeNull();
  });

  test('✓ with no weight on a barbell exercise flags the weight field', async () => {
    const db = await openWorkout();
    await type('Reps, série 1, Barbell Squat', '5');
    await press('Concluir série 1, Barbell Squat');
    expect(await screen.findByLabelText('kg, série 1, Barbell Squat (em falta)')).toBeTruthy();
    expect((await firstSet(db)).completedAt).toBeNull();
  });

  test('a bodyweight exercise can be done with no weight', async () => {
    const db = await openWorkout(PULLUPS);
    await type('Reps, série 1, Pullups', '8');
    await press('Concluir série 1, Pullups');
    await waitFor(async () => expect((await firstSet(db)).completedAt).not.toBeNull());
  });

  test('an absurd weight is rejected with a message', async () => {
    const db = await openWorkout();
    await type('kg, série 1, Barbell Squat', '1500');
    expect(await screen.findByText('O peso tem de estar entre 0 e 1000 kg.')).toBeTruthy();
    expect((await firstSet(db)).weightKg).toBe(0);
  });

  test('a comma decimal is saved', async () => {
    const db = await openWorkout();
    await type('kg, série 1, Barbell Squat', '82,5');
    await waitFor(async () => expect((await firstSet(db)).weightKg).toBe(82.5));
  });

  test('"Adicionar série" adds a set copying the one before', async () => {
    const db = await openWorkout();
    await type('kg, série 2, Barbell Squat', '90');
    await type('Reps, série 2, Barbell Squat', '6');
    await waitFor(async () => expect((await getActiveWorkout(db))!.exercises[0].sets[1].reps).toBe(6));
    await press('Adicionar série, Barbell Squat');
    await waitFor(async () =>
      expect((await getActiveWorkout(db))!.exercises[0].sets.map((s) => [s.weightKg, s.reps])).toEqual([
        [0, 0],
        [90, 6],
        [90, 6],
      ]),
    );
    expect(await screen.findAllByDisplayValue('90')).toHaveLength(2);
  });

  test('Terminar asks for confirmation before finishing', async () => {
    const db = await openWorkout();
    const alert = jest.spyOn(Alert, 'alert');
    await type('kg, série 1, Barbell Squat', '100');
    await type('Reps, série 1, Barbell Squat', '5');
    await press('Concluir série 1, Barbell Squat');
    await screen.findByRole('button', { name: 'Desfazer série 1, Barbell Squat' });

    await press('Terminar treino');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(await getActiveWorkout(db)).not.toBeNull();

    await answerAlert(alert, 'default');
    expect(await screen.findByText('Treino terminado')).toBeTruthy();
    expect(screen.getByText('500 kg')).toBeTruthy();
    expect(await getActiveWorkout(db)).toBeNull();
  });

  test('Descartar asks for confirmation, then deletes the workout and goes home', async () => {
    const db = await openWorkout();
    const alert = jest.spyOn(Alert, 'alert');
    await press('Descartar treino');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(await getActiveWorkout(db)).not.toBeNull();

    await answerAlert(alert, 'destructive');
    await waitFor(async () => expect(await getActiveWorkout(db)).toBeNull());
    expect(await screen.findByRole('button', { name: 'Treino vazio' })).toBeTruthy();
  });
});

describe('home screen', () => {
  test('"Treino vazio" starts a workout and opens it', async () => {
    const db = await createSeededDb();
    await render(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: 'Treino vazio' }));
    expect(await screen.findByRole('button', { name: 'Terminar treino' })).toBeTruthy();
    expect((await getActiveWorkout(db))?.name).toBe('Treino livre');
  });

  test('tapping a routine starts a workout from it', async () => {
    const db = await createSeededDb();
    await createRoutine(db, { name: 'Pernas', items: [{ exerciseId: SQUAT, targetSets: 3, targetReps: 5, restSeconds: 180 }] });
    await render(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: 'Iniciar Pernas' }));
    expect(await screen.findByLabelText('kg, série 3, Barbell Squat')).toBeTruthy();
    expect((await getActiveWorkout(db))?.routineId).not.toBeNull();
  });

  test('with an active workout shows "Retomar treino" instead of starting another', async () => {
    const db = await createSeededDb();
    await createRoutine(db, { name: 'Pernas', items: [] });
    await startWorkout(db, { name: 'Costas', now: new Date().toISOString() });
    await render(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: 'Retomar treino' }));
    expect(await screen.findByRole('button', { name: 'Terminar treino' })).toBeTruthy();
  });

  test('with an active workout there is no way to start another', async () => {
    const db = await createSeededDb();
    await createRoutine(db, { name: 'Pernas', items: [] });
    await startWorkout(db, { now: new Date().toISOString() });
    await render(db, '/');
    await screen.findByRole('button', { name: 'Retomar treino' });
    expect(screen.queryByRole('button', { name: 'Treino vazio' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Iniciar Pernas' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Editar Pernas' })).toBeTruthy();
  });
});

describe('rest timer', () => {
  beforeEach(() => resetFake());

  test("✓ starts the routine's rest; the time can be changed and skipped", async () => {
    await openWorkout(); // 180 s rest
    await type('kg, série 1, Barbell Squat', '100');
    await type('Reps, série 1, Barbell Squat', '5');
    await press('Concluir série 1, Barbell Squat');
    expect(await screen.findByText('3:00')).toBeTruthy();
    expect(fake.scheduled).toHaveLength(1);

    await press('Mais 15 segundos de descanso');
    expect(await screen.findByText('3:15')).toBeTruthy();
    await press('Menos 15 segundos de descanso');
    expect(await screen.findByText('3:00')).toBeTruthy();

    await press('Saltar descanso');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Saltar descanso' })).toBeNull());
    expect(fake.scheduled).toHaveLength(0);
  });

  test('a rest that was running is shown again when the workout reopens', async () => {
    const db = await createSeededDb();
    const id = await startWorkout(db, { now: new Date().toISOString() });
    await startRest(db, 120);
    await render(db, `/workout/${id}`);
    expect(await screen.findByText(/^(2:00|1:5\d)$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saltar descanso' })).toBeTruthy();
  });

  test('starting a workout sets up notifications: channel first, then the permission request', async () => {
    const db = await createSeededDb();
    await render(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: 'Treino vazio' }));
    await screen.findByRole('button', { name: 'Terminar treino' });
    await waitFor(() => expect(fake.events.slice(0, 2)).toEqual(['channel:rest', 'request']));
  });
});
