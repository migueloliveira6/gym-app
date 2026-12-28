import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { sessionMinutes } from '@/domain/coach/training';
import type { PlanExercise, TrainingPlan } from '@/domain/coach/types';
import { exerciseInfo } from '@/domain/exerciseInfo';
import { formatDuration, formatKg } from '@/domain/format';
import { BODYWEIGHT_EQUIPMENT } from '@/domain/workoutFlow';

import { count } from '../labels';
import { Text } from '../Text';
import { colors } from '../theme';
import { Fold } from './Fold';
import { Notes } from './Notes';

const needsWeight = (e: PlanExercise) => e.weightKg === null && exerciseInfo(e.exerciseId)?.equipment !== BODYWEIGHT_EQUIPMENT;

/** The days of the plan, one open at a time. */
export function TrainingPart({ training, names }: { training: TrainingPlan; names: Map<string, string> }) {
  const [open, setOpen] = useState(0);
  return (
    <>
      <Notes notes={training.notes} />
      <View style={styles.list}>
        {training.days.map(({ name, exercises }, i) => (
          <Fold
            key={name}
            title={name}
            summary={`${count(exercises.length, 'exercício', 'exercícios')}, ${sessionMinutes(exercises)} min`}
            open={open === i}
            onToggle={() => setOpen(open === i ? -1 : i)}
          >
            {exercises.some(needsWeight) && (
              <Text size={14} color={colors.activeMuted} style={styles.reserve}>
                Onde não há peso, escolhe um peso que deixe 2 a 3 repetições em reserva.
              </Text>
            )}
            {exercises.map((e) => (
              <Pressable
                key={e.exerciseId}
                accessibilityRole="button"
                accessibilityHint="Mostra como se faz"
                onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.exerciseId } })}
                style={({ pressed }) => [styles.exercise, pressed && styles.pressed]}
              >
                <View style={styles.name}>
                  <Text weight={700} style={styles.grow}>
                    {names.get(e.exerciseId) ?? e.exerciseId}
                  </Text>
                  {e.weightKg !== null && (
                    <Text weight={700} color={colors.sage} tabular>
                      {`${formatKg(e.weightKg)} kg`}
                    </Text>
                  )}
                </View>
                <Text size={14} tabular>
                  {`${count(e.targetSets, 'série', 'séries')} de ${e.repsMin} a ${e.targetReps} reps, ${formatDuration(e.restSeconds)} de descanso`}
                </Text>
                <Text size={14} color={colors.activeMuted}>
                  {e.why}
                </Text>
              </Pressable>
            ))}
          </Fold>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  reserve: { paddingBottom: 10 },
  exercise: { paddingVertical: 12, gap: 3, borderTopWidth: 1, borderTopColor: colors.fill },
  name: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
  pressed: { opacity: 0.6 },
});
