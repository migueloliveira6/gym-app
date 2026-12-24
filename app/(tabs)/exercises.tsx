import { router } from 'expo-router';
import { useState } from 'react';

import { IconButton } from '@/ui/controls';
import { ExerciseBrowser, NO_FILTER } from '@/ui/ExerciseBrowser';
import { TopBar } from '@/ui/Halves';
import { colors } from '@/ui/theme';

export default function ExercisesScreen() {
  const [filter, setFilter] = useState(NO_FILTER);
  return (
    <ExerciseBrowser
      tab
      bar={
        <TopBar
          title="Exercícios"
          actions={<IconButton label="Novo exercício" icon="plus" size={24} color={colors.ink} onPress={() => router.push('/exercise/new')} />}
        />
      }
      filter={filter}
      onFilter={setFilter}
      onPick={(exercise) => router.push({ pathname: '/exercise/[id]', params: { id: exercise.id } })}
    />
  );
}
