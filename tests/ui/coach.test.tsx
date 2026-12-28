import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import exercises from '../../assets/exercises.json';
import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { setBodyweight } from '@/db/repos/bodyweight';
import { latestCoachPlan, listCoachPlans, saveCoachPlan } from '@/db/repos/coachPlans';
import { seedExercises } from '@/db/repos/exercises';
import { createRoutine, listRoutines } from '@/db/repos/routines';
import { setSetting } from '@/db/repos/settings';
import { createPlan, createRoutines } from '@/domain/coach/coach';
import type { CoachAnswers } from '@/domain/coach/types';
import { toLisbonDate } from '@/domain/dates';

import HomeScreen from '../../app/(tabs)/index';
import PlanScreen from '../../app/coach/[id]';
import PlansScreen from '../../app/coach/plans';
import QuestionsScreen from '../../app/coach/questions';
import SettingsScreen from '../../app/settings';
import { INPUTS } from '../helpers/coachPlan';
import { BENCH, daysAgo, logWorkout, trainRoutine } from '../helpers/fixtures';
import { createMemoryDb } from '../helpers/memoryDb';

const ROUTES = { index: HomeScreen, 'coach/[id]': PlanScreen, 'coach/plans': PlansScreen, 'coach/questions': QuestionsScreen, settings: SettingsScreen };
const DISCLAIMER = 'Isto não é aconselhamento médico nem nutricional profissional.';
const { sex: _sex, bodyweightKg: _kg, kcalAdjust: _kcal, ...ANSWERS } = INPUTS;

async function newDb({ body = true } = {}): Promise<Db> {
  const db = await createMemoryDb();
  await seedExercises(db, exercises);
  if (body) {
    await setSetting(db, 'sex', 'male');
    await setBodyweight(db, toLisbonDate(daysAgo(0)), 80);
  }
  return db;
}
const makePlan = (db: Db, patch: Partial<CoachAnswers> = {}, days = 1) => createPlan(db, { ...ANSWERS, ...patch }, daysAgo(days));

async function open(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(ROUTES, { initialUrl, wrapper });
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const selected = (name: string) => button(name).props.accessibilityState?.selected;

/** Presses the button of the last alert whose style matches. */
async function answerAlert(alert: jest.SpyInstance, style: AlertButton['style']) {
  const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((b) => b.style === style)?.onPress?.());
}
afterEach(() => jest.restoreAllMocks());

describe('the questions', () => {
  test('from Início to a plan, writing only the age, the height and the goal', async () => {
    const db = await newDb();
    await open(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: /^Treinador/ }));
    await screen.findByText(DISCLAIMER);
    await fireEvent.changeText(screen.getByLabelText('Idade'), '25');
    await fireEvent.changeText(screen.getByLabelText('Altura (cm)'), '180');
    await press('Ganhar massa');
    await press('Criar plano');

    expect(await screen.findByText(/^3 dias por semana/)).toBeTruthy();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
    expect((await latestCoachPlan(db))!.inputs).toMatchObject({ age: 25, heightCm: 180, goal: 'muscle', experience: 'beginner', days: 3, minutes: 60, gear: 'gym', meals: 4 });
  });

  test('says what is missing, one thing at a time, and makes no plan until then', async () => {
    const db = await newDb();
    await open(db, '/coach/questions');
    await screen.findByText(DISCLAIMER);
    await press('Criar plano');
    expect(screen.getByText('Escreve a tua idade, entre 12 e 99 anos.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Idade'), '25');
    await fireEvent.changeText(screen.getByLabelText('Altura (cm)'), '1,80');
    await press('Criar plano');
    expect(screen.getByText('Escreve a tua altura em centímetros, entre 120 e 230.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Altura (cm)'), '180');
    await press('Criar plano');
    expect(screen.getByText('Escolhe um objetivo.')).toBeTruthy();
    expect(await listCoachPlans(db)).toEqual([]);
  });

  test('without the weight or the table it sends to the settings', async () => {
    const db = await newDb({ body: false });
    await open(db, '/coach/questions');
    await screen.findByText(/^Falta o teu peso corporal e a tabela/);
    await press('Criar plano');
    expect(await listCoachPlans(db)).toEqual([]);
    await press('Abrir definições');
    expect(await screen.findByLabelText('Peso corporal (kg)')).toBeTruthy();
  });

  test('comes filled in with the last answers', async () => {
    const db = await newDb();
    await makePlan(db, { goal: 'strength', avoid: ['knees'], priorities: ['chest', 'biceps'], restrictions: ['vegan'], excludedFoods: ['tofu'], heightCm: 175 });
    await open(db, '/coach/questions');
    expect((await screen.findByLabelText('Altura (cm)')).props.value).toBe('175');
    for (const name of ['Ganhar força', 'Joelhos', 'Peito', 'Bíceps', 'Vegano']) expect([name, selected(name)]).toEqual([name, true]);
    for (const name of ['Ganhar massa', 'Lombar', 'Costas', 'Sem glúten']) expect([name, selected(name)]).toEqual([name, false]);
    expect(screen.getByText('Tofu firme')).toBeTruthy();
  });

  test('up to 2 priorities: a third one takes the place of the first', async () => {
    const db = await newDb();
    await makePlan(db, { priorities: ['chest', 'biceps'] });
    await open(db, '/coach/questions');
    await screen.findByText(DISCLAIMER);
    await press('Costas');
    expect([selected('Peito'), selected('Bíceps'), selected('Costas')]).toEqual([false, true, true]);
  });

  test('foods to leave out are picked from the list', async () => {
    const db = await newDb();
    await makePlan(db);
    await open(db, '/coach/questions');
    await screen.findByText(DISCLAIMER);
    await press('Escolher alimentos');
    await press('Peito de frango, assado');
    await press('Feito');
    await press('Criar plano');
    await waitFor(async () => expect((await latestCoachPlan(db))!.inputs.excludedFoods).toEqual(['frango']));
  });
});

describe('the plan', () => {
  test('training: the days, each exercise with its sets and the reason', async () => {
    const db = await newDb();
    await logWorkout(db, daysAgo(5), [[BENCH, [[100, 1]]]]);
    await makePlan(db);
    await open(db, '/coach/current');
    expect(await screen.findByText('4\u00a0dias por semana, 60\u00a0min')).toBeTruthy();
    const bench = screen.getByRole('button', { name: /^Barbell Bench Press - Medium Grip/ });
    expect(bench).toHaveTextContent(/3 séries de 6 a 10 reps, 2:00 de descanso/);
    expect(bench).toHaveTextContent(/72,5 kg/);
    expect(bench).toHaveTextContent(/o movimento de base para o peito/);
    expect(screen.getByText(/escolhe um peso que deixe 2 a 3 repetições em reserva/)).toBeTruthy();
    // The other days open one at a time.
    expect(screen.queryByText('Barbell Squat')).toBeNull();
    await press(/^Dia B · Inferior/);
    expect(screen.getByText('Barbell Squat')).toBeTruthy();
  });

  test('nutrition: the targets, where they come from, and two options for each meal', async () => {
    const db = await newDb();
    await makePlan(db);
    await open(db, '/coach/current');
    await fireEvent.press(await screen.findByRole('button', { name: 'Nutrição' }));
    expect(screen.getByText('2\u00a0930 kcal por dia')).toBeTruthy();
    expect(screen.getByText('144 g de proteína, 406 g de hidratos e 81 g de gordura')).toBeTruthy();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
    expect(screen.getByText('Iogurte grego magro')).toBeTruthy();
    expect(screen.getByText('Ovo cozido')).toBeTruthy();
    await press(/^Porquê estes números/);
    expect(screen.getByText(/^Calorias: em repouso gastas/)).toBeTruthy();
  });

  test('under 18 there is training, and in the nutrition only the advice', async () => {
    const db = await newDb();
    await makePlan(db, { age: 16 });
    await open(db, '/coach/current');
    await fireEvent.press(await screen.findByRole('button', { name: 'Nutrição' }));
    expect(screen.getByText('Sem plano de nutrição')).toBeTruthy();
    expect(screen.getByText(/^Com menos de 18 anos/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Porquê/ })).toBeNull();
  });

  test('"Criar rotinas" asks first, adds one a day and goes to where they are', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await newDb();
    await createRoutine(db, { name: 'A minha', items: [] });
    await makePlan(db);
    await open(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: /^Treinador/ }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Criar rotinas' }));
    expect(alert.mock.calls[0][0]).toBe('Criar 4 rotinas?');
    await answerAlert(alert, 'cancel');
    expect(await listRoutines(db)).toHaveLength(1);

    await press('Criar rotinas');
    await answerAlert(alert, 'default');
    expect(await screen.findByRole('button', { name: 'Iniciar Treinador: Dia A · Superior' })).toBeTruthy();
    expect(await listRoutines(db)).toHaveLength(5);
  });

  test('with its routines made it does not offer them again, unless they were deleted', async () => {
    const db = await newDb();
    const plan = await createRoutines(db, await makePlan(db));
    await open(db, '/coach/current');
    expect(await screen.findByText(/^As rotinas deste plano estão no Início/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Criar rotinas' })).toBeNull();
    screen.unmount();
    for (const id of plan.training.routineIds) await db.run('DELETE FROM routines WHERE id = ?', [id]);
    await open(db, '/coach/current');
    expect(await screen.findByRole('button', { name: 'Criar rotinas' })).toBeTruthy();
  });

  test('in Início the days of the plan not done yet come first, so after day A it is day B', async () => {
    const db = await newDb();
    const old = await createRoutine(db, { name: 'A minha', items: [{ exerciseId: BENCH, targetSets: 1, targetReps: 5, restSeconds: 60 }] });
    const { training } = await createRoutines(db, await makePlan(db, { days: 2 }, 5));
    await trainRoutine(db, old, daysAgo(9));
    await trainRoutine(db, training.routineIds[0], daysAgo(1));
    await open(db, '/');
    const starts = await screen.findAllByRole('button', { name: /^Iniciar / });
    expect(starts.map((b) => b.props.accessibilityLabel.replace('Iniciar ', ''))).toEqual(['Treinador: Dia B · Corpo inteiro', 'A minha', 'Treinador: Dia A · Corpo inteiro']);
  });

  test('"Variar exercícios" shows the next ones', async () => {
    const db = await newDb();
    await makePlan(db);
    await open(db, '/coach/current');
    await screen.findByText('Barbell Bench Press - Medium Grip');
    await press('Variar exercícios');
    await waitFor(() => expect(screen.queryByText('Barbell Bench Press - Medium Grip')).toBeNull());
    expect((await latestCoachPlan(db))!.training.variant).toBe(1);
  });
});

describe('the suggestions of the week', () => {
  /** A plan from 10 days ago and two workouts since with every set at the top of the reps. */
  async function readyToGoUp() {
    const db = await newDb();
    await makePlan(db, {}, 10);
    await setBodyweight(db, toLisbonDate(daysAgo(2)), 80);
    for (const day of [6, 2]) await logWorkout(db, daysAgo(day), [[BENCH, [[60, 10], [60, 10], [60, 10]]]]);
    return db;
  }
  const benchWeight = async (db: Db) => (await latestCoachPlan(db))!.training.days.flatMap((d) => d.exercises).find((e) => e.exerciseId === BENCH)!.weightKg;

  test('Início says how many there are', async () => {
    await open(await readyToGoUp(), '/');
    expect(await screen.findByText('1 sugestão para esta semana')).toBeTruthy();
  });

  test.each([
    ['Aceitar', 62.5],
    ['Rejeitar', 60],
  ])('%s: only then does the plan change, and the suggestion goes away', async (answer, kg) => {
    const db = await readyToGoUp();
    await open(db, '/');
    await fireEvent.press(await screen.findByRole('button', { name: 'Treinador, 1 sugestão para esta semana' }));
    expect(await screen.findByText('1 sugestão')).toBeTruthy(); // opens where there is something to answer
    expect(screen.getByText('Barbell Bench Press - Medium Grip: de 60 para 62,5 kg')).toBeTruthy();
    expect(screen.getByText(/^Chegaste às 10 repetições/)).toBeTruthy();
    expect(await benchWeight(db)).toBeNull();
    await press(new RegExp(`^${answer}`));
    await waitFor(async () => expect(await benchWeight(db)).toBe(kg));
    await waitFor(() => expect(screen.queryByText(/^Chegaste às 10 repetições/)).toBeNull());
    expect(screen.getByText('Nada a mudar')).toBeTruthy();
    await press('Treino');
    if (answer === 'Aceitar') expect(screen.getByText('62,5 kg')).toBeTruthy();
  });

  test('a new plan opens on the training, even with calories left to answer from before', async () => {
    const db = await newDb();
    for (const [day, kg] of [[16, 80], [15, 80], [2, 82], [1, 82]]) await setBodyweight(db, toLisbonDate(daysAgo(day)), kg);
    await makePlan(db, { goal: 'maintain' }, 20);
    await open(db, '/coach/current?tab=week');
    await screen.findByText(/^Descer para/);
    await press('Mais opções');
    await press('Responder outra vez');
    await fireEvent.press(await screen.findByRole('button', { name: 'Criar plano' }));
    expect(await screen.findByRole('button', { name: 'Criar rotinas' })).toBeTruthy();
    expect(await listCoachPlans(db)).toHaveLength(2);
    await press('Semana');
    expect(screen.getByText(/^Descer para/)).toBeTruthy();
  });

  test('accepting fewer days shows the new plan', async () => {
    const db = await newDb();
    await makePlan(db, { days: 4 }, 25);
    await setBodyweight(db, toLisbonDate(daysAgo(1)), 80);
    await open(db, '/coach/current?tab=week');
    await fireEvent.press(await screen.findByRole('button', { name: 'Aceitar: Passar para 2 dias por semana' }));
    expect(await screen.findByText(/^2 dias por semana/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Criar rotinas' })).toBeTruthy();
  });

  test('with nothing to answer it opens on the training, and the week says so', async () => {
    const db = await newDb();
    await makePlan(db);
    await open(db, '/coach/current');
    expect(await screen.findByText('4\u00a0dias por semana, 60\u00a0min')).toBeTruthy();
    await press('Semana');
    expect(screen.getByText('Nada a mudar')).toBeTruthy();
  });

  test('without weigh-ins it asks for one, with the way there', async () => {
    const db = await newDb();
    await makePlan(db, {}, 10);
    await open(db, '/coach/current?tab=week');
    await screen.findByText('Pesa-te esta semana');
    expect(screen.queryByRole('button', { name: /^Aceitar/ })).toBeNull();
    await press('Registar peso');
    expect(await screen.findByLabelText('Peso corporal (kg)')).toBeTruthy();
  });
});

describe('the plans before', () => {
  test('are listed and shown as they were made, with nothing to change, and deleting asks first', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await newDb();
    const old = await makePlan(db, { days: 2, goal: 'strength' }, 40);
    old.training.days[0].name = 'Dia A · Como era';
    await saveCoachPlan(db, old);
    const current = await makePlan(db, {}, 1);

    await open(db, '/coach/current');
    await fireEvent.press(await screen.findByRole('button', { name: 'Mais opções' }));
    await press('Planos anteriores');
    await fireEvent.press(await screen.findByRole('button', { name: /Ganhar força, 2 dias/ }));
    expect(await screen.findByRole('button', { name: /^Dia A · Como era/ })).toBeTruthy();
    for (const name of ['Criar rotinas', 'Variar exercícios']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Semana' })).toBeNull();

    await press('Mais opções');
    await press('Apagar plano');
    await answerAlert(alert, 'cancel');
    expect(await listCoachPlans(db)).toHaveLength(2);
    await press('Mais opções');
    await press('Apagar plano');
    await answerAlert(alert, 'destructive');
    expect((await listCoachPlans(db)).map((p) => p.id)).toEqual([current.id]);
  });
});
