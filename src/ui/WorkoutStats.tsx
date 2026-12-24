import { StyleSheet, View } from 'react-native';

import { formatDurationShort, formatVolume } from '@/domain/format';

import { count } from './labels';
import { Text } from './Text';
import { colors } from './theme';

/** The three numbers of a finished workout, on the sage half. */
export function WorkoutStats({ durationSeconds, volumeKg, setCount }: { durationSeconds: number; volumeKg: number; setCount: number }) {
  const duration = formatDurationShort(durationSeconds);
  const volume = `${formatVolume(volumeKg)} kg`;
  return (
    <View style={styles.stats}>
      <Stat value={duration} label="duração" says={`${duration} de duração`} />
      <Stat value={volume} label="volume" says={`${volume} de volume`} />
      <Stat value={String(setCount)} label={setCount === 1 ? 'série' : 'séries'} says={count(setCount, 'série', 'séries')} />
    </View>
  );
}

/** A number over what it is, read as one phrase. */
function Stat({ value, label, says }: { value: string; label: string; says: string }) {
  return (
    <View accessible accessibilityLabel={says}>
      <Text size={26} weight={800} color={colors.ink} tabular>
        {value}
      </Text>
      <Text size={15} color={colors.sageMuted}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginTop: 28 },
});
