import fs from 'fs';
import path from 'path';

import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import seedJson from '../../assets/exercises.json';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { createExercise } from '@/db/repos/exercises';
import { addExercise, addSet, startWorkout } from '@/db/repos/workouts';
import { BODY_BACK, BODY_FRONT } from '@/ui/bodyShapes';
import { EXERCISE_PHOTOS } from '@/ui/photoFiles';
import { MUSCLE_LABELS } from '@/ui/labels';

import ExercisesScreen from '../../app/(tabs)/exercises';
import ExerciseDetailScreen from '../../app/exercise/[id]';
import WorkoutScreen from '../../app/workout/[id]';
import { BENCH, createSeededDb } from '../helpers/fixtures';

const ROUTES = { '(tabs)/exercises': ExercisesScreen, 'exercise/[id]': ExerciseDetailScreen, 'workout/[id]': WorkoutScreen };

async function render(db: Db, initialUrl: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter(ROUTES, { initialUrl, wrapper });
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

describe('the files', () => {
  test('the list, the photos in assets/photos and the exercises match', () => {
    const files = fs.readdirSync(path.join(__dirname, '../../assets/photos')).map((f) => f.replace(/\.webp$/, ''));
    const listed = Object.keys(EXERCISE_PHOTOS);
    expect([...listed].sort()).toEqual([...files].sort());
    const ids = new Set(seedJson.map((e) => e.id));
    expect(listed.filter((id) => !ids.has(id))).toEqual([]);
    expect(listed).toHaveLength(873);
    expect(listed.filter((id) => !EXERCISE_PHOTOS[id]())).toEqual([]); // every require resolves
  });

  test('every muscle of the app can be painted on the body', () => {
    const painted = new Set([...BODY_FRONT, ...BODY_BACK].map((shape) => shape.muscle));
    expect(Object.keys(MUSCLE_LABELS).filter((muscle) => !painted.has(muscle))).toEqual([]);
  });
});

describe('how an exercise is done', () => {
  test('its page shows the start and the end of the movement, and the muscles', async () => {
    await render(await createSeededDb(), `/exercise/${BENCH}`);
    expect(await screen.findByLabelText('Início do movimento')).toBeTruthy();
    expect(screen.getByLabelText('Fim do movimento')).toBeTruthy();
    expect(screen.getByLabelText('Trabalha: Peito. Ajudam: Ombros, Tríceps')).toBeTruthy();
  });

  test('an exercise of mine has no photos, only the muscle', async () => {
    const db = await createSeededDb();
    const { id } = await createExercise(db, { name: 'Remada do Luís', muscleGroup: 'lats' });
    await render(db, `/exercise/${id}`);
    expect(await screen.findByLabelText('Trabalha: Dorsais')).toBeTruthy();
    expect(screen.queryByLabelText('Início do movimento')).toBeNull();
  });

  test('in the workout it is in the options of the exercise', async () => {
    const db = await createSeededDb();
    const id = await startWorkout(db, { now: new Date().toISOString() });
    await addSet(db, await addExercise(db, id, BENCH));
    await render(db, `/workout/${id}`);
    expect(await screen.findByText('Barbell Bench Press - Medium Grip')).toBeTruthy();
    expect(screen.queryByLabelText('Início do movimento')).toBeNull();

    await press('Opções do exercício');
    await press('Como se faz');
    expect(await screen.findByLabelText('Início do movimento')).toBeTruthy();
    expect(screen.getByLabelText('Trabalha: Peito. Ajudam: Ombros, Tríceps')).toBeTruthy();
    await press('Fechar');
    expect(screen.queryByLabelText('Início do movimento')).toBeNull();
  });

  test('the lists have a small photo of each exercise', async () => {
    const db = await createSeededDb();
    await createExercise(db, { name: 'Remada do Luís', muscleGroup: 'lats' });
    await render(db, '/exercises');
    await screen.findByRole('button', { name: 'Remada do Luís' });
    expect(screen.getAllByTestId('exercise-thumb', { includeHiddenElements: true })).toHaveLength(8); // one per row
    expect(screen.getAllByTestId('exercise-thumb-photo', { includeHiddenElements: true })).toHaveLength(7); // not for mine
  });
});
