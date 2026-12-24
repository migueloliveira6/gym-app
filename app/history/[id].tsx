import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import {
  deleteWorkout,
  getWorkoutDetail,
  removeHistorySet,
  type HistoryExercise,
  type HistorySet,
  type WorkoutDetail,
} from '@/db/repos/history';
import { MAX_REPS, MAX_WEIGHT_KG, updateSet } from '@/db/repos/workouts';
import { formatLisbonDateTime } from '@/domain/dates';
import { formatDurationShort, formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { showAlert } from '@/ui/alert';
import { Button, SymbolButton } from '@/ui/controls';
import { colors, spacing, tabularNums, touchTarget } from '@/ui/theme';

/** A past workout: its sets, correcting them, and deleting the whole workout. */
export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const [workout, setWorkout] = useState<WorkoutDetail | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  const reload = useCallback(() => getWorkoutDetail(db, id).then(setWorkout), [db, id]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (workout === undefined) return <View style={styles.screen} />;
  if (workout === null) {
    return (
      <View style={[styles.screen, styles.content]}>
        <Text style={styles.muted}>Este treino já não existe.</Text>
      </View>
    );
  }

  function confirmDelete() {
    showAlert('Apagar treino?', 'Os recordes e os ranks voltam a ser calculados sem ele. Não dá para desfazer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await deleteWorkout(db, id);
          router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title} accessibilityRole="header">
        {workout.name}
      </Text>
      <Text style={styles.muted}>{formatLisbonDateTime(workout.startedAt)}</Text>
      <Text style={[styles.stats, tabularNums]}>
        {formatDurationShort(workout.durationSeconds)} · {formatKg(workout.volumeKg)} kg · {workout.setCount}{' '}
        {workout.setCount === 1 ? 'série' : 'séries'}
      </Text>

      <Button
        label={editing ? 'Concluído' : 'Editar'}
        variant="secondary"
        onPress={() => {
          if (editing) reload();
          setEditing(!editing);
        }}
      />

      {workout.exercises.map((exercise) => (
        <ExerciseCard key={exercise.id} exercise={exercise} editing={editing} onRemoved={reload} />
      ))}

      <Button label="Apagar treino" variant="danger" onPress={confirmDelete} />
    </ScrollView>
  );
}

function ExerciseCard({ exercise, editing, onRemoved }: { exercise: HistoryExercise; editing: boolean; onRemoved: () => void }) {
  let working = 0;
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={exercise.exerciseName}
        accessibilityHint="Abre o detalhe do exercício"
        onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: exercise.exerciseId } })}
      >
        <Text style={styles.cardTitle}>{exercise.exerciseName}</Text>
      </Pressable>
      {exercise.note && <Text style={styles.muted}>{exercise.note}</Text>}
      {exercise.sets.map((set, index) => {
        if (!set.isWarmup) working++;
        const shownAs = set.isWarmup ? 'A' : String(working);
        return editing ? (
          <EditableSet key={set.id} set={set} number={index + 1} shownAs={shownAs} exercise={exercise} onRemoved={onRemoved} />
        ) : (
          <View key={set.id} style={styles.setRow}>
            <Text style={[styles.setNumber, set.isWarmup && styles.warmup]}>{shownAs}</Text>
            <Text style={[styles.setText, tabularNums]}>{`${formatKg(set.weightKg)} × ${set.reps}`}</Text>
          </View>
        );
      })}
    </View>
  );
}

const toText = (value: number) => (value ? formatKg(value) : '');

/** Same rules as in the active workout: each valid value is saved as it is typed. */
function EditableSet({
  set,
  number,
  shownAs,
  exercise,
  onRemoved,
}: {
  set: HistorySet;
  number: number;
  shownAs: string;
  exercise: HistoryExercise;
  onRemoved: () => void;
}) {
  const db = useDb();
  const [weightText, setWeightText] = useState(toText(set.weightKg));
  const [repsText, setRepsText] = useState(toText(set.reps));
  const [error, setError] = useState<string | null>(null);
  const where = `série ${number}, ${exercise.exerciseName}`;

  function save(text: string, field: 'weightKg' | 'reps') {
    const value = parseDecimal(text);
    if (value === null) return setError(null);
    const ok = field === 'weightKg' ? value <= MAX_WEIGHT_KG : Number.isInteger(value) && value >= 1 && value <= MAX_REPS;
    if (!ok) {
      return setError(
        field === 'weightKg'
          ? `O peso tem de estar entre 0 e ${MAX_WEIGHT_KG} kg.`
          : `As reps têm de ser um número inteiro entre 1 e ${MAX_REPS}.`,
      );
    }
    setError(null);
    updateSet(db, set.id, { [field]: value });
  }

  function confirmRemove() {
    showAlert(`Remover a série ${number}?`, 'Os recordes e os ranks voltam a ser calculados sem ela.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await removeHistorySet(db, set.id);
          onRemoved();
        },
      },
    ]);
  }

  return (
    <View>
      <View style={styles.setRow}>
        <Text style={[styles.setNumber, set.isWarmup && styles.warmup]}>{shownAs}</Text>
        <TextInput
          accessibilityLabel={`kg, ${where}`}
          value={weightText}
          onChangeText={(text) => {
            setWeightText(text);
            save(text, 'weightKg');
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={[styles.input, tabularNums]}
        />
        <Text style={styles.times}>×</Text>
        <TextInput
          accessibilityLabel={`Reps, ${where}`}
          value={repsText}
          onChangeText={(text) => {
            setRepsText(text);
            save(text, 'reps');
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          style={[styles.input, tabularNums]}
        />
        <SymbolButton label={`Remover ${where}`} symbol="✕" onPress={confirmRemove} />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
  stats: { color: colors.text, fontSize: 15 },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: spacing.xs },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600', minHeight: 32 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36 },
  setNumber: { width: 28, color: colors.textMuted, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  warmup: { color: '#FBBF24' },
  setText: { color: colors.text, fontSize: 16 },
  input: {
    flex: 1,
    minHeight: touchTarget,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 17,
  },
  times: { color: colors.textMuted, fontSize: 16 },
  error: { color: colors.danger, fontSize: 13, paddingLeft: 36 },
});
