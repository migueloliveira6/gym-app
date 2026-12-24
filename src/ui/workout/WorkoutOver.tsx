import { router } from 'expo-router';

import { Button } from '../controls';
import { HalvesScroll, TopBar } from '../Halves';
import { Text } from '../Text';
import { colors } from '../theme';

/** Instead of a workout that was finished or discarded meanwhile. */
export function WorkoutOver() {
  return (
    <HalvesScroll
      bar={<TopBar title="Treino" />}
      top={
        <Text size={32} weight={800} color={colors.ink}>
          Este treino já não está ativo.
        </Text>
      }
    >
      <Button label="Voltar ao início" onPress={() => router.replace('/')} />
    </HalvesScroll>
  );
}
