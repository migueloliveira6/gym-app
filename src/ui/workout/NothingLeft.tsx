import { StyleSheet, View } from 'react-native';

import { Button, TextButton } from '../controls';
import { Text } from '../Text';
import { useWorkoutSizes } from './layout';

/** Instead of a set, when the exercise in view has none to do: add one, go on, or finish. */
export function NothingLeft({
  title,
  onAddSet,
  continueIn,
  onContinue,
  onAddExercise,
  onFinish,
  onSkipRest,
}: {
  title?: string;
  /** Undefined in a workout with no exercises. */
  onAddSet?: () => void;
  /** Another exercise that still has sets to do; without one, the workout can end here. */
  continueIn?: string;
  onContinue: () => void;
  onAddExercise: () => void;
  onFinish: () => void;
  /** While a rest is running. */
  onSkipRest?: () => void;
}) {
  const sizes = useWorkoutSizes();
  return (
    <View style={[styles.panel, { minHeight: sizes.panel }]}>
      {title && (
        <Text size={20} weight={700} accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      )}
      {continueIn && <Button label={`Continuar em ${continueIn}`} onPress={onContinue} />}
      {onAddSet && <Button label="Adicionar série" icon="plus" variant="secondary" onPress={onAddSet} />}
      {!continueIn && (
        <>
          <Button label="Adicionar exercício" icon="plus" variant="secondary" onPress={onAddExercise} />
          <Button label="Terminar treino" onPress={onFinish} />
        </>
      )}
      {onSkipRest && <TextButton label="Saltar descanso" onPress={onSkipRest} />}
    </View>
  );
}

const styles = StyleSheet.create({ panel: { gap: 12 }, title: { marginBottom: 4 } });
