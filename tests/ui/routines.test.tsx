import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { createRoutine, getRoutine, listRoutines } from '@/db/repos/routines';

import HomeScreen from '../../app/(tabs)/index';
import RoutineEditorScreen from '../../app/routine/[id]';
import { BENCH, createSeededDb, FLYES } from '../helpers/fixtures';

async function openHome(db: Db, initialUrl = '/') {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter({ index: HomeScreen, 'routine/[id]': RoutineEditorScreen }, { initialUrl, wrapper });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

afterEach(() => jest.restoreAllMocks());

test('with no routines the home screen says so', async () => {
  await openHome(await createSeededDb());
  expect(await screen.findByText('Cria a tua primeira rotina')).toBeTruthy();
});

test('a new routine with two exercises shows up on the home screen', async () => {
  const db = await createSeededDb();
  await openHome(db);
  await press('Nova rotina');
  await fireEvent.changeText(await screen.findByLabelText('Nome da rotina'), 'Push');

  await press('Adicionar exercício');
  await fireEvent.press(await screen.findByRole('button', { name: 'Barbell Bench Press - Medium Grip' }));
  await press('Adicionar exercício');
  await fireEvent.press(await screen.findByRole('button', { name: 'Dumbbell Flyes' }));
  await press('Mais séries: Dumbbell Flyes');
  await press('Guardar');

  expect(await screen.findByText('Push')).toBeTruthy();
  expect(screen.getByText('Ainda não feita, 2 exercícios')).toBeTruthy();
  const [summary] = await listRoutines(db);
  const routine = await getRoutine(db, summary.id);
  expect(routine?.items.map((i) => [i.exerciseId, i.targetSets, i.targetReps, i.restSeconds])).toEqual([
    [BENCH, 3, 10, 90],
    [FLYES, 4, 10, 90],
  ]);
});

test('adding an exercise to a routine has the muscle and equipment filters of the Exercícios tab', async () => {
  const db = await createSeededDb();
  await openHome(db);
  await press('Nova rotina');
  await fireEvent.changeText(await screen.findByLabelText('Nome da rotina'), 'Peito');
  await press('Adicionar exercício');
  await screen.findByRole('button', { name: 'Barbell Squat' });

  await press('Filtros');
  await press('Peito'); // muscle chip
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Barbell Squat' })).toBeNull());
  expect(screen.getByRole('button', { name: 'Barbell Bench Press - Medium Grip' })).toBeTruthy();

  await press('Halteres'); // equipment chip
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Barbell Bench Press - Medium Grip' })).toBeNull());
  await fireEvent.press(screen.getByRole('button', { name: 'Dumbbell Flyes' }));
  await press('Guardar');

  const [summary] = await listRoutines(db);
  expect((await getRoutine(db, summary.id))?.items.map((i) => i.exerciseId)).toEqual([FLYES]);
});

test('a filter that matches nothing says so in the picker', async () => {
  await openHome(await createSeededDb());
  await press('Nova rotina');
  await press('Adicionar exercício');
  await fireEvent.changeText(await screen.findByLabelText('Pesquisar exercícios'), 'zzz');
  expect(await screen.findByText('Nenhum exercício encontrado.')).toBeTruthy();
});

test('editing a routine removes an exercise', async () => {
  const db = await createSeededDb();
  const id = await createRoutine(db, {
    name: 'Push',
    items: [
      { exerciseId: BENCH, targetSets: 3, targetReps: 8, restSeconds: 120 },
      { exerciseId: FLYES, targetSets: 3, targetReps: 12, restSeconds: 60 },
    ],
  });
  await openHome(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Editar Push' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Mover ou remover Barbell Bench Press - Medium Grip' }));
  await press('Remover da rotina');
  await press('Guardar');

  await screen.findByText('Ainda não feita, 1 exercício');
  expect((await getRoutine(db, id))?.items.map((i) => i.exerciseId)).toEqual([FLYES]);
});

test('an exercise opens to change its sets and closes the other one', async () => {
  const db = await createSeededDb();
  const id = await createRoutine(db, {
    name: 'Push',
    items: [
      { exerciseId: BENCH, targetSets: 3, targetReps: 8, restSeconds: 120 },
      { exerciseId: FLYES, targetSets: 4, targetReps: 12, restSeconds: 0 },
    ],
  });
  await openHome(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Editar Push' }));
  expect(await screen.findByText('2 exercícios, 7 séries')).toBeTruthy();
  expect(screen.getByText('3 × 8, descanso 2:00')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Mais séries/ })).toBeNull(); // all closed at first

  await press('Dumbbell Flyes, 4 × 12, sem descanso');
  await press('Mais séries: Dumbbell Flyes');
  expect(screen.getByText('2 exercícios, 8 séries')).toBeTruthy();
  await press('Barbell Bench Press - Medium Grip, 3 × 8, descanso 2:00');
  await press('Mais descanso: Barbell Bench Press - Medium Grip');
  expect(screen.queryByRole('button', { name: 'Mais séries: Dumbbell Flyes' })).toBeNull();
  await press('Guardar');

  await screen.findByRole('button', { name: 'Editar Push' });
  expect((await getRoutine(db, id))?.items.map((i) => [i.targetSets, i.restSeconds])).toEqual([[3, 135], [5, 0]]);
});

test('an exercise moves up and down from its menu', async () => {
  const db = await createSeededDb();
  const item = { targetSets: 3, targetReps: 8, restSeconds: 60 };
  const id = await createRoutine(db, { name: 'Push', items: [{ exerciseId: BENCH, ...item }, { exerciseId: FLYES, ...item }] });
  await openHome(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Editar Push' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Mover ou remover Dumbbell Flyes' }));
  expect(screen.queryByRole('button', { name: 'Descer' })).toBeNull(); // it is the last one
  await press('Subir');
  await press('Guardar');
  await screen.findByRole('button', { name: 'Editar Push' });
  expect((await getRoutine(db, id))?.items.map((i) => i.exerciseId)).toEqual([FLYES, BENCH]);
});

test('a double tap on "Guardar" creates only one routine', async () => {
  const db = await createSeededDb();
  await openHome(db);
  await press('Nova rotina');
  await fireEvent.changeText(await screen.findByLabelText('Nome da rotina'), 'Push');
  // The second tap comes while the first save is being written (fireEvent would wait for it).
  const { onClick } = screen.getByRole('button', { name: 'Guardar' }).props;
  await act(async () => {
    onClick({});
    await Promise.resolve();
    onClick({});
  });
  await screen.findByRole('button', { name: 'Editar Push' });
  expect(await listRoutines(db)).toHaveLength(1);
});

test('with nothing to go back to (a reloaded page), saving goes to the start', async () => {
  await openHome(await createSeededDb(), '/routine/new');
  await fireEvent.changeText(await screen.findByLabelText('Nome da rotina'), 'Push');
  await press('Guardar');
  expect(await screen.findByRole('button', { name: 'Editar Push' })).toBeTruthy();
});

test('saving without a name asks for one', async () => {
  await openHome(await createSeededDb());
  await press('Nova rotina');
  await fireEvent.press(await screen.findByRole('button', { name: 'Guardar' }));
  expect(await screen.findByText('Dá um nome à rotina.')).toBeTruthy();
});

test('deleting a routine asks first, then removes it', async () => {
  const db = await createSeededDb();
  await createRoutine(db, { name: 'Push', items: [] });
  const alert = jest.spyOn(Alert, 'alert');
  await openHome(db);
  await fireEvent.press(await screen.findByRole('button', { name: 'Editar Push' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Mais opções' }));
  await press('Apagar rotina');

  expect(alert).toHaveBeenCalledTimes(1);
  expect(await listRoutines(db)).toHaveLength(1);
  const buttons = alert.mock.calls[0][2] ?? [];
  const confirm = buttons.find((b) => b.style === 'destructive');
  await act(async () => confirm?.onPress?.());

  await waitFor(async () => expect(await listRoutines(db)).toHaveLength(0));
  expect(await screen.findByText('Cria a tua primeira rotina')).toBeTruthy();
});
