import { router, type Href } from 'expo-router';

import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';

import { showAlert } from '../alert';

/** Leaves the workout's screens behind, so "back" does not return to a workout that is over. */
function leaveTo(href: Href) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
}

/** Ending the workout, always after asking. */
export function useEndWorkout() {
  const store = useActiveWorkoutStore();
  const anyDone = useActiveWorkout((s) => s.workout?.exercises.some((e) => e.sets.some((set) => set.completedAt)) ?? false);

  function confirmFinish() {
    const message = anyDone
      ? 'As séries por concluir não ficam guardadas.'
      : 'Ainda não concluíste nenhuma série: terminar agora apaga este treino.';
    showAlert('Terminar treino?', message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Terminar',
        style: 'default',
        onPress: async () => {
          const summary = await store.getState().finish();
          leaveTo(summary ? '/summary' : '/');
        },
      },
    ]);
  }

  function confirmDiscard() {
    showAlert('Descartar treino?', 'Perdes todas as séries deste treino.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: async () => {
          await store.getState().discard();
          leaveTo('/');
        },
      },
    ]);
  }

  return { confirmFinish, confirmDiscard };
}
