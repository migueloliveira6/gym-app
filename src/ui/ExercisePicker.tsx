import { useState } from 'react';
import { Modal } from 'react-native';

import type { Exercise } from '@/db/repos/exercises';

import { ExerciseBrowser, NO_FILTER } from './ExerciseBrowser';
import { TopBar } from './Halves';

/** Full-screen exercise list; calls onPick with the chosen one. The filters stay set between picks. */
export function ExercisePicker({
  visible,
  onPick,
  onClose,
}: {
  visible: boolean;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState(NO_FILTER);
  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <ExerciseBrowser
        bar={<TopBar title="Adicionar exercício" back backLabel="Fechar" onBack={onClose} />}
        onPick={onPick}
        filter={filter}
        onFilter={setFilter}
        autoFocus
      />
    </Modal>
  );
}
