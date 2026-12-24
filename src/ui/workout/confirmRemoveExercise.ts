import type { ActiveExercise } from '@/db/repos/workouts';

import { showAlert } from '../alert';

/** Removing an exercise deletes its sets in this workout, so it asks first. */
export function confirmRemoveExercise(exercise: ActiveExercise, remove: (id: string) => void) {
  showAlert(`Remover ${exercise.exerciseName}?`, 'As séries deste exercício neste treino são apagadas.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Remover', style: 'destructive', onPress: () => remove(exercise.id) },
  ]);
}
