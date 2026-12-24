import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ActiveWorkout } from '@/db/repos/workouts';
import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';

import { PILL_HEIGHT, useAboveDock } from './Dock';
import { Icon } from './Icon';
import { Text } from './Text';
import { colors, maxWidth } from './theme';
import { useElapsed } from './useElapsed';
import { useKeyboardOpen } from './useKeyboardOpen';

/** Above the dock, in every tab: goes back to the workout in progress. Nothing without one. */
export function ResumePill() {
  const store = useActiveWorkoutStore();
  const workout = useActiveWorkout((s) => s.workout);
  const typing = useKeyboardOpen();
  useFocusEffect(
    useCallback(() => {
      store.getState().load();
    }, [store]),
  );
  return workout && !typing && <Pill workout={workout} />;
}

function Pill({ workout }: { workout: ActiveWorkout }) {
  const bottom = useAboveDock();
  const elapsed = useElapsed(workout.startedAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Retomar treino"
      onPress={() => router.push({ pathname: '/workout/[id]', params: { id: workout.id } })}
      style={[styles.pill, { bottom }]}
    >
      <Text size={15} weight={600} color={colors.ink} tabular numberOfLines={1} style={styles.name}>
        {`${workout.name} em curso, ${elapsed}`}
      </Text>
      <View style={styles.action}>
        <Text size={15} weight={700} color={colors.ink}>
          Retomar
        </Text>
        <Icon name="right" size={18} color={colors.ink} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    width: '88%',
    maxWidth: maxWidth - 48,
    height: PILL_HEIGHT,
    paddingLeft: 20,
    paddingRight: 12,
    borderRadius: PILL_HEIGHT / 2,
    backgroundColor: colors.sage,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  name: { flex: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
