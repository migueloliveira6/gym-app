import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { saveCoachPlan } from '@/db/repos/coachPlans';
import { createRoutine } from '@/db/repos/routines';
import * as workoutsRepo from '@/db/repos/workouts';
import { getActiveWorkout, startWorkout } from '@/db/repos/workouts';
import { startRest } from '@/services/restTimer';

import HomeScreen from '../../app/(tabs)/index';
import SummaryScreen from '../../app/summary';
import WorkoutScreen from '../../app/workout/[id]';
import AllExercisesScreen from '../../app/workout/all';
import { samplePlan } from '../helpers/coachPlan';
import { BENCH, createSeededDb, daysAgo, FLYES, logWorkout, PULLUPS, SQUAT } from '../helpers/fixtures';
import { fake, resetFake } from '../helpers/fakeNotifications';

const ROUTES = { index: HomeScreen, 'workout/[id]': WorkoutScreen, 'workout/all': AllExercisesScreen, summary: SummaryScreen };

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

/** Fills in and completes the set on screen. */
async function doSet(title: string, kg: string, reps: string) {
  await type(`kg, ${title}`, kg);
  await type(`Reps, ${title}`, reps);
  await press(`Concluir ${title}`);
}

/** Lets time go by; `renderRouter` turns on jest's fake timers. */
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

/** "Saltar" ignores taps right after ✓ (a double tap): wait that out first. */
async function skipRest() {
  await wait(650);
  await press('Saltar descanso');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Saltar descanso' })).toBeNull());
}

const values = (field: 'kg' | 'Reps', title: string) => screen.getByLabelText(`${field}, ${title}`).props.value;
const savedSets = async (db: Db, exercise = 0) =>
  (await getActiveWorkout(db))!.exercises[exercise].sets.map((s) => [s.weightKg, s.reps, s.completedAt !== null]);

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
    expect(await screen.findByRole('button', { name: 'Corrigir série 1, Barbell Squat' })).toBeTruthy();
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
    await press('Série 2, Barbell Squat');
    await type('kg, série 2, Barbell Squat', '90');
    await type('Reps, série 2, Barbell Squat', '6');
    await waitFor(async () => expect((await getActiveWorkout(db))!.exercises[0].sets[1].reps).toBe(6));
    await press('Opções do exercício');
    await press('Adicionar série');
    await waitFor(async () =>
      expect((await getActiveWorkout(db))!.exercises[0].sets.map((s) => [s.weightKg, s.reps])).toEqual([
        [0, 0],
        [90, 6],
        [90, 6],
      ]),
    );
    expect(await screen.findAllByText('90 kg × 6')).toHaveLength(2);
  });

  test('Terminar asks for confirmation before finishing', async () => {
    const db = await openWorkout();
    const alert = jest.spyOn(Alert, 'alert');
    await type('kg, série 1, Barbell Squat', '100');
    await type('Reps, série 1, Barbell Squat', '5');
    await press('Concluir série 1, Barbell Squat');
    await screen.findByRole('button', { name: 'Corrigir série 1, Barbell Squat' });

    await press('Terminar treino');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(await getActiveWorkout(db)).not.toBeNull();

    await answerAlert(alert, 'default');
    expect(await screen.findByText('Pernas terminado')).toBeTruthy();
    expect(screen.getByText('500 kg')).toBeTruthy();
    expect(await getActiveWorkout(db)).toBeNull();
  });

  test('Descartar asks for confirmation, then deletes the workout and goes home', async () => {
    const db = await openWorkout();
    const alert = jest.spyOn(Alert, 'alert');
    await press('Ver o treino todo');
    await fireEvent.press(await screen.findByRole('button', { name: 'Descartar treino' }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(await getActiveWorkout(db)).not.toBeNull();

    await answerAlert(alert, 'destructive');
    await waitFor(async () => expect(await getActiveWorkout(db)).toBeNull());
    expect(await screen.findByRole('button', { name: 'Treino vazio' })).toBeTruthy();
  });
});

describe('one exercise at a time', () => {
  const S1 = 'série 1, Barbell Squat';
  const S2 = 'série 2, Barbell Squat';

  /** A workout from a routine with a squat (2 sets) and flyes (1 set). */
  async function openTwo(restSeconds = 0): Promise<Db> {
    const db = await createSeededDb();
    const routineId = await createRoutine(db, {
      name: 'Pernas',
      items: [
        { exerciseId: SQUAT, targetSets: 2, targetReps: 5, restSeconds },
        { exerciseId: FLYES, targetSets: 1, targetReps: 12, restSeconds },
      ],
    });
    const id = await startWorkout(db, { routineId, now: new Date().toISOString() });
    await render(db, `/workout/${id}`);
    await screen.findByText('Barbell Squat');
    return db;
  }

  test('a repeated set takes one tap', async () => {
    const db = await openTwo();
    await doSet(S1, '100', '5');
    await screen.findByRole('button', { name: `Concluir ${S2}` });
    expect([values('kg', S2), values('Reps', S2)]).toEqual(['100', '5']);
    expect(await savedSets(db)).toEqual([[100, 5, true], [0, 0, false]]); // only a suggestion so far

    await press(`Concluir ${S2}`);
    await waitFor(async () => expect(await savedSets(db)).toEqual([[100, 5, true], [100, 5, true]]));
    expect(await screen.findByText('Dumbbell Flyes')).toBeTruthy(); // and on to the next exercise
  });

  test("the first time, the reps come from the routine and only the weight is missing", async () => {
    const db = await openTwo();
    expect([values('kg', S1), values('Reps', S1)]).toEqual(['', '5']);
    expect(screen.getAllByText('5 reps')).toHaveLength(2); // both sets in the list
    expect(await savedSets(db)).toEqual([[0, 0, false], [0, 0, false]]); // only a suggestion so far

    await press(`Concluir ${S1}`);
    expect(await screen.findByText('Falta o peso.')).toBeTruthy();
    await type(`kg, ${S1} (em falta)`, '60');
    await press(`Concluir ${S1}`);
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([60, 5, true]));
  });

  test("a bodyweight exercise with the routine's reps takes one tap", async () => {
    const db = await openWorkout(PULLUPS);
    await press('Concluir série 1, Pullups');
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([0, 5, true]));
  });

  test("the first set suggests last time's values, and tapping them copies them", async () => {
    const db = await createSeededDb();
    await logWorkout(db, daysAgo(3), [[SQUAT, [[80, 5], [85, 3]]]]);
    const routineId = await createRoutine(db, { name: 'Pernas', items: [{ exerciseId: SQUAT, targetSets: 2, targetReps: 5, restSeconds: 0 }] });
    await render(db, `/workout/${await startWorkout(db, { routineId, now: new Date().toISOString() })}`);

    await screen.findByText('Série 1 de 2');
    expect([values('kg', S1), values('Reps', S1)]).toEqual(['80', '5']);
    await type(`kg, ${S1}`, '60');
    await press(`Usar anterior, ${S1}`);
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([80, 5, false]));
    expect(values('kg', S1)).toBe('80');
  });

  test('− and + change 2.5 kg and 1 rep, never below 0 kg and 1 rep', async () => {
    const db = await openTwo();
    await press('Mais peso');
    await press('Mais peso');
    await press('Menos peso');
    await press('Mais reps');
    await press('Mais reps');
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([2.5, 7, false])); // from the routine's 5
    for (let i = 0; i < 3; i++) await press('Menos peso');
    for (let i = 0; i < 7; i++) await press('Menos reps');
    expect([values('kg', S1), values('Reps', S1)]).toEqual(['0', '1']);
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([0, 1, false]));
  });

  test('a done set can be corrected from the list, and undone', async () => {
    const db = await openTwo();
    await doSet(S1, '100', '5');
    await screen.findByRole('button', { name: `Concluir ${S2}` });
    await press('Série 1, Barbell Squat');
    await type(`kg, ${S1}`, '105');
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([105, 5, true]));

    await press(`Desfazer ${S1}`);
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([105, 5, false]));
    expect(screen.getByRole('button', { name: `Concluir ${S1}` })).toBeTruthy(); // still on it
  });

  test('a done set refuses 0 reps and, with a barbell, 0 kg', async () => {
    const db = await openTwo();
    await doSet(S1, '100', '5');
    await screen.findByRole('button', { name: `Concluir ${S2}` });
    await press('Série 1, Barbell Squat');
    await type(`Reps, ${S1}`, '0');
    expect(await screen.findByText('As reps têm de ser um número inteiro entre 1 e 100.')).toBeTruthy();
    await type(`Reps, ${S1}`, '5');
    await type(`kg, ${S1}`, '0');
    expect(await screen.findByText('Falta o peso.')).toBeTruthy();
    expect((await savedSets(db))[0]).toEqual([100, 5, true]);

    await press('Continuar');
    expect(await screen.findByRole('button', { name: `Concluir ${S2}` })).toBeTruthy();
  });

  test('the arrows go through the exercises', async () => {
    await openTwo();
    await press('Exercício seguinte');
    expect(await screen.findByLabelText('kg, série 1, Dumbbell Flyes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Exercício seguinte' }).props.accessibilityState.disabled).toBe(true);
    await press('Exercício anterior');
    expect(await screen.findByLabelText(`kg, ${S1}`)).toBeTruthy();
  });

  test('a set can become a warm-up, and is no longer counted', async () => {
    const db = await openTwo();
    await press('Opções do exercício');
    await press('Passar a aquecimento');
    expect(await screen.findByRole('button', { name: 'Concluir aquecimento, Barbell Squat' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Série 1, Barbell Squat' })).toBeTruthy(); // the second one
    expect((await firstSet(db)).isWarmup).toBe(true);
  });

  test('a note is written from the menu and shown under the name', async () => {
    const db = await openTwo();
    await press('Opções do exercício');
    await press('Escrever nota');
    await type('Nota, Barbell Squat', 'Cinto na última');
    await press('Feito');
    expect(await screen.findByText('Cinto na última')).toBeTruthy();
    await waitFor(async () => expect((await getActiveWorkout(db))!.exercises[0].note).toBe('Cinto na última'));
  });

  test('removing every set shows what to do next', async () => {
    const db = await openWorkout();
    for (let left = 1; left >= 0; left--) {
      await press('Opções do exercício');
      await press('Remover série');
      await waitFor(async () => expect(await savedSets(db)).toHaveLength(left));
    }
    expect(await screen.findByRole('button', { name: 'Adicionar série' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Adicionar exercício' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Terminar treino' })).toBeTruthy();
    await press('Adicionar série');
    expect(await screen.findByRole('button', { name: `Concluir ${S1}` })).toBeTruthy();
  });

  test('removing the exercise in view asks first and moves on, even when it is the last', async () => {
    const db = await openTwo();
    const alert = jest.spyOn(Alert, 'alert');
    for (const next of ['Dumbbell Flyes', 'Adiciona o primeiro exercício']) {
      await press('Opções do exercício');
      await press('Remover do treino');
      await answerAlert(alert, 'destructive');
      expect(await screen.findByText(next)).toBeTruthy();
    }
    expect((await getActiveWorkout(db))!.exercises).toEqual([]);
  });

  test('an exercise already done offers one more set or to go on', async () => {
    const db = await openTwo();
    await doSet(S1, '100', '5');
    await fireEvent.press(await screen.findByRole('button', { name: `Concluir ${S2}` }));
    await screen.findByText('Dumbbell Flyes');
    await press('Exercício anterior');
    await screen.findByText('Exercício feito');
    await press('Continuar em Dumbbell Flyes');
    expect(await screen.findByLabelText('kg, série 1, Dumbbell Flyes')).toBeTruthy();
    await press('Exercício anterior');
    await press('Adicionar série');
    expect(await screen.findByRole('button', { name: 'Concluir série 3, Barbell Squat' })).toBeTruthy();
    expect(await savedSets(db)).toHaveLength(3);
  });

  test('adding an exercise creates its first set and goes to it', async () => {
    const db = await createSeededDb();
    await render(db, `/workout/${await startWorkout(db, { now: new Date().toISOString() })}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Adicionar exercício' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Dumbbell Flyes' }));
    expect(await screen.findByRole('button', { name: 'Concluir série 1, Dumbbell Flyes' })).toBeTruthy();
    expect(await savedSets(db)).toEqual([[0, 0, false]]);
  });

  test('choosing an exercise has the muscle and equipment filters, here and in the whole workout', async () => {
    const db = await createSeededDb();
    await render(db, `/workout/${await startWorkout(db, { now: new Date().toISOString() })}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Adicionar exercício' }));
    await screen.findByRole('button', { name: 'Barbell Squat' });
    await press('Filtros');
    await press('Peito');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Barbell Squat' })).toBeNull());
    await press('Dumbbell Flyes');
    await screen.findByRole('button', { name: 'Concluir série 1, Dumbbell Flyes' });

    await press('Ver o treino todo');
    await fireEvent.press(await screen.findByRole('button', { name: 'Adicionar exercício' }));
    await screen.findByRole('button', { name: 'Barbell Squat' });
    await press('Filtros');
    await press('Peito');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Barbell Squat' })).toBeNull());
  });

  test('the rest shows what comes next, and the set just done can be corrected', async () => {
    const db = await openTwo(120);
    await doSet(S1, '100', '5');
    expect(await screen.findByText('A seguir, série 2 de 2')).toBeTruthy();
    expect(screen.getByText('de 2:00')).toBeTruthy();
    expect(screen.getAllByText('100 kg × 5')).toHaveLength(2); // next and just done

    await press(`Corrigir ${S1}`);
    await type(`kg, ${S1}`, '95');
    await waitFor(async () => expect((await savedSets(db))[0]).toEqual([95, 5, true]));
    await press('Continuar');
    expect(await screen.findByText('A seguir, série 2 de 2')).toBeTruthy(); // the rest is still on
  });

  test('the rest before an exercise done for the first time shows its reps', async () => {
    const db = await openTwo(120);
    await doSet(S1, '100', '5');
    await skipRest();
    await press(`Concluir ${S2}`);
    expect(await screen.findByText('A seguir, série 1 de 1')).toBeTruthy();
    expect(screen.getByText('12 reps')).toBeTruthy();
    expect(await savedSets(db, 1)).toEqual([[0, 0, false]]);
  });

  test('during a rest you can do another exercise, and tapping the countdown goes back to it', async () => {
    await openTwo(120);
    await doSet(S1, '100', '5');
    await screen.findByText('A seguir, série 2 de 2');
    await press('Ver o treino todo');
    await fireEvent.press(await screen.findByRole('button', { name: 'Ir para Dumbbell Flyes' }));

    expect(await screen.findByLabelText('kg, série 1, Dumbbell Flyes')).toBeTruthy();
    await press('Ver o descanso');
    expect(await screen.findByText('A seguir, série 2 de 2')).toBeTruthy();
  });

  test('when the rest ends the next set comes up by itself, but whoever moved stays there', async () => {
    const db = await openTwo(1); // one second
    await doSet(S1, '100', '5');
    expect(await screen.findByRole('button', { name: `Concluir ${S2}` }, { timeout: 3000 })).toBeTruthy();

    // A tap meant for "Saltar" just as the time ran out must not log the set.
    await press(`Concluir ${S2}`);
    expect((await savedSets(db))[1]).toEqual([0, 0, false]);

    await wait(650);
    await press(`Concluir ${S2}`);
    await waitFor(async () => expect((await savedSets(db))[1]).toEqual([100, 5, true]));
    await fireEvent.press(await screen.findByRole('button', { name: 'Corrigir série 2, Barbell Squat' }));
    await wait(1300);
    expect(screen.getByLabelText(`kg, ${S2}`)).toBeTruthy();
  });

  test('a rest that ended while the app was closed is not shown', async () => {
    const db = await createSeededDb();
    const id = await startWorkout(db, { now: new Date().toISOString() });
    await startRest(db, 60, Date.now() - 120_000);
    await render(db, `/workout/${id}`);
    expect(await screen.findByText('Adiciona o primeiro exercício')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Saltar descanso' })).toBeNull();
  });
});

describe('the whole workout', () => {
  async function openAll(): Promise<Db> {
    const db = await createSeededDb();
    const routineId = await createRoutine(db, {
      name: 'Push',
      items: [BENCH, SQUAT, FLYES].map((exerciseId) => ({ exerciseId, targetSets: 2, targetReps: 5, restSeconds: 0 })),
    });
    await render(db, `/workout/${await startWorkout(db, { routineId, now: new Date().toISOString() })}`);
    await screen.findByText('Barbell Bench Press - Medium Grip');
    await doSet('série 1, Barbell Bench Press - Medium Grip', '60', '5');
    await screen.findByRole('button', { name: /^Concluir série 2/ });
    await press('Ver o treino todo');
    await screen.findByText('1 de 6 séries');
    return db;
  }

  test('lists every exercise with its done sets and opens the tapped one', async () => {
    await openAll();
    expect(screen.getByText('300 kg até agora')).toBeTruthy();
    expect(screen.getByText('1 de 2 séries')).toBeTruthy();
    expect(screen.getAllByText('0 de 2 séries')).toHaveLength(2);
    await press('Ir para Dumbbell Flyes');
    expect(await screen.findByLabelText('kg, série 1, Dumbbell Flyes')).toBeTruthy();
  });

  test('moves an exercise down and removes one, from its menu', async () => {
    const db = await openAll();
    const order = async () => (await getActiveWorkout(db))!.exercises.map((e) => e.exerciseId);
    await press('Mover ou remover Barbell Squat');
    await press('Descer');
    await waitFor(async () => expect(await order()).toEqual([BENCH, FLYES, SQUAT]));

    const alert = jest.spyOn(Alert, 'alert');
    await press('Mover ou remover Barbell Squat');
    await press('Remover do treino');
    await answerAlert(alert, 'destructive');
    await waitFor(async () => expect(await order()).toEqual([BENCH, FLYES]));
  });

  test('going back returns to the exercise you were on', async () => {
    await openAll();
    await press('Voltar');
    expect(await screen.findByLabelText('kg, série 2, Barbell Bench Press - Medium Grip')).toBeTruthy();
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
    expect(await screen.findByRole('button', { name: 'Série 3, Barbell Squat' })).toBeTruthy();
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

    await skipRest();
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

test('a weight the coach decided after the last time comes suggested, says so, and is only saved with ✓', async () => {
  const db = await createSeededDb();
  await logWorkout(db, daysAgo(3), [[BENCH, [[55, 10], [55, 10]]], [FLYES, [[12, 12]]]]);
  const routineId = await createRoutine(db, {
    name: 'Treinador: Dia A · Superior',
    items: [BENCH, FLYES].map((exerciseId) => ({ exerciseId, targetSets: 3, targetReps: 10, restSeconds: 120 })),
  });
  const plan = samplePlan({ createdAt: daysAgo(1) }); // bench at 60 kg, flyes without a weight
  plan.training.routineIds = [routineId];
  await saveCoachPlan(db, plan);

  await render(db, `/workout/${await startWorkout(db, { routineId, now: new Date().toISOString() })}`);
  await screen.findByRole('button', { name: /^Usar peso do Treinador, série 1/ });
  const title = `série 1, ${(await getActiveWorkout(db))!.exercises[0].exerciseName}`;
  expect(values('kg', title)).toBe('60');
  expect(values('Reps', title)).toBe('10');
  expect((await firstSet(db)).weightKg).toBe(0);
  await press(`Concluir ${title}`);
  await waitFor(async () => expect((await savedSets(db))[0]).toEqual([60, 10, true]));

  // The other exercise has no weight from the coach: it goes on from last time.
  await skipRest();
  await press('Exercício seguinte');
  await screen.findByRole('button', { name: /^Usar anterior, série 1/ });
});
