import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, type ScrollViewInstance } from 'react-native';

import type { ActiveExercise } from '@/db/repos/workouts';
import { formatKg } from '@/domain/format';
import { setTitle, shownValues } from '@/domain/workoutFlow';

import { Icon } from '../Icon';
import { Text } from '../Text';
import { colors, touchTarget } from '../theme';

type Values = { weightKg: number; reps: number };

/** The sets of the exercise: tap one to fill it in or correct it below. Scrolls when they don't fit. */
export function SetList({
  exercise,
  previous,
  selectedId,
  onSelect,
}: {
  exercise: ActiveExercise;
  previous: Values[];
  selectedId?: string;
  onSelect: (setId: string) => void;
}) {
  const list = useRef<ScrollViewInstance>(null);
  const selected = exercise.sets.findIndex((s) => s.id === selectedId);
  useEffect(() => {
    list.current?.scrollTo({ y: Math.max(0, selected - 1) * touchTarget, animated: false });
  }, [exercise.id, selected]);

  return (
    <ScrollView ref={list} style={styles.list}>
      {exercise.sets.map((set) => {
        const title = setTitle(exercise, set.id);
        const done = set.completedAt !== null;
        const current = set.id === selectedId;
        const { weightKg, reps } = shownValues(exercise, set, previous);
        const quiet = !done && !current;
        return (
          <Pressable
            key={set.id}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${exercise.exerciseName}`}
            accessibilityState={{ selected: current }}
            onPress={() => onSelect(set.id)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Text size={15} color={colors.sageMuted} style={styles.title}>
              {title.replace('Aquecimento', 'Aquec.')}
            </Text>
            <Text size={17} weight={quiet ? 500 : 600} color={quiet ? colors.sageMuted : colors.ink} tabular style={styles.values}>
              {weightKg === null && reps === null ? 'por fazer' : `${formatKg(weightKg ?? 0)} kg × ${reps ?? 0}`}
            </Text>
            {current && (
              <Text size={14} weight={700} color={colors.ink}>
                {done ? 'a corrigir' : 'agora'}
              </Text>
            )}
            {done && <Icon name="check" size={20} color={colors.ink} strokeWidth={2.8} />}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, marginTop: 14 },
  row: { height: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.sageTrack },
  pressed: { opacity: 0.6 },
  title: { width: 70 },
  values: { flex: 1 },
});
