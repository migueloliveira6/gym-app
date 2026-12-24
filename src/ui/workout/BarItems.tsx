import { StyleSheet, View } from 'react-native';

import { TextButton } from '../controls';
import { Text } from '../Text';
import { colors } from '../theme';
import { useElapsed } from '../useElapsed';

/** How long the workout has been going, next to its name in the bar. */
export function Elapsed({ startedAt }: { startedAt: string }) {
  return (
    <Text size={17} color={colors.sageMuted} tabular accessibilityLabel="Tempo de treino">
      {useElapsed(startedAt)}
    </Text>
  );
}

/** "Terminar", at the end of the bar. */
export function FinishButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.finish}>
      <TextButton label="Terminar" accessibilityLabel="Terminar treino" color={colors.ink} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  finish: { marginRight: 6 }, // the bar is laid out for icons, which have more room around them
});
