import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { deleteWorkout, getWorkoutDetail, removeHistorySet, type HistoryExercise, type HistorySet } from '@/db/repos/history';
import { MAX_REPS, MAX_WEIGHT_KG, updateSet } from '@/db/repos/workouts';
import { formatLisbonDateTime } from '@/domain/dates';
import { formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { setTitle } from '@/domain/workoutFlow';
import { showAlert } from '@/ui/alert';
import { IconButton, TextButton } from '@/ui/controls';
import { fontFamily } from '@/ui/fonts';
import { goBack } from '@/ui/goBack';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { Icon } from '@/ui/Icon';
import { Menu } from '@/ui/Menu';
import { Text } from '@/ui/Text';
import { colors, tabularNums, touchTarget } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';
import { WorkoutStats } from '@/ui/WorkoutStats';

/** A past workout: its sets, correcting them, and deleting the whole workout. */
export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const [version, setVersion] = useState(0); // goes up to read the workout again
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const load = useCallback(async () => (await getWorkoutDetail(db, id)) ?? ('missing' as const), [db, id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const workout = useFocusData(load);
  const reload = () => setVersion((v) => v + 1);

  if (workout === null || workout === 'missing') {
    return (
      <HalvesScroll
        bar={<TopBar back title="Treino" />}
        top={
          <Text size={32} weight={800} color={colors.ink}>
            {workout ? 'Este treino já não existe.' : ' '}
          </Text>
        }
      >
        {null}
      </HalvesScroll>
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
          goBack('/history');
        },
      },
    ]);
  }

  function finishEditing() {
    setEditing(false);
    reload();
  }

  return (
    <>
      <HalvesScroll
        bar={
          <TopBar
            back
            title="Treino"
            actions={
              editing ? (
                <TextButton label="Concluído" color={colors.ink} onPress={finishEditing} />
              ) : (
                <IconButton label="Mais opções" icon="more" color={colors.ink} onPress={() => setMenu(true)} />
              )
            }
          />
        }
        top={
          <>
            <Text size={40} weight={800} color={colors.ink} accessibilityRole="header">
              {workout.name}
            </Text>
            <Text color={colors.sageMuted}>{formatLisbonDateTime(workout.startedAt)}</Text>
            <WorkoutStats {...workout} />
          </>
        }
      >
        {workout.exercises.map((exercise, index) => (
          <ExerciseSets key={exercise.id} exercise={exercise} editing={editing} first={index === 0} onRemoved={reload} />
        ))}
      </HalvesScroll>
      <Menu
        visible={menu}
        onClose={() => setMenu(false)}
        sections={[
          {
            title: workout.name,
            items: [
              { label: 'Editar', hint: 'corrigir ou remover séries', onPress: () => setEditing(true) },
              { label: 'Apagar treino', danger: true, onPress: confirmDelete },
            ],
          },
        ]}
      />
    </>
  );
}

function ExerciseSets({ exercise, editing, first, onRemoved }: { exercise: HistoryExercise; editing: boolean; first: boolean; onRemoved: () => void }) {
  return (
    <View style={!first && styles.exercise}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={exercise.exerciseName}
        accessibilityHint="Abre o detalhe do exercício"
        onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: exercise.exerciseId } })}
        style={({ pressed }) => [styles.name, pressed && styles.pressed]}
      >
        <Text size={17} weight={700} style={styles.nameText}>
          {exercise.exerciseName}
        </Text>
        <Icon name="right" size={18} color={colors.textMuted} />
      </Pressable>
      {exercise.note && (
        <Text size={14} color={colors.textMuted} style={styles.note}>
          {exercise.note}
        </Text>
      )}
      {exercise.sets.map((set) => {
        const title = setTitle(exercise, set.id);
        if (editing) return <EditableSet key={set.id} set={set} title={title} exercise={exercise} onRemoved={onRemoved} />;
        return (
          <View key={set.id} style={styles.set}>
            <SetTitle title={title} />
            <Text weight={600} color={set.isWarmup ? colors.textMuted : colors.text} tabular>
              {`${formatKg(set.weightKg)} kg × ${set.reps}`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function SetTitle({ title }: { title: string }) {
  return (
    <Text size={15} color={colors.textMuted} style={styles.setTitle}>
      {title.replace('Aquecimento', 'Aquec.')}
    </Text>
  );
}

const toText = (value: number) => (value ? formatKg(value) : '');

/** Same rules as in the active workout: each valid value is saved as it is typed. */
function EditableSet({ set, title, exercise, onRemoved }: { set: HistorySet; title: string; exercise: HistoryExercise; onRemoved: () => void }) {
  const db = useDb();
  const [weightText, setWeightText] = useState(toText(set.weightKg));
  const [repsText, setRepsText] = useState(toText(set.reps));
  const [error, setError] = useState<string | null>(null);
  const where = `${title.toLowerCase()}, ${exercise.exerciseName}`;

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
    showAlert(`Remover ${title.toLowerCase()}?`, 'Os recordes e os ranks voltam a ser calculados sem ela.', [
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
      <View style={[styles.set, styles.setEditing]}>
        <SetTitle title={title} />
        <TextInput
          accessibilityLabel={`kg, ${where}`}
          value={weightText}
          onChangeText={(text) => {
            setWeightText(text);
            save(text, 'weightKg');
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          selectTextOnFocus
          style={[styles.input, tabularNums]}
        />
        <Text color={colors.textMuted}>kg ×</Text>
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
        <View style={styles.remove}>
          <IconButton label={`Remover ${where}`} icon="close" onPress={confirmRemove} />
        </View>
      </View>
      {error && (
        <Text size={14} color={colors.danger} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  exercise: { marginTop: 14, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
  name: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameText: { flex: 1 },
  note: { marginBottom: 6 },
  pressed: { opacity: 0.6 },
  set: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 },
  setEditing: { minHeight: 56 },
  setTitle: { width: 70 },
  input: {
    flex: 1,
    minWidth: 0,
    height: touchTarget,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.outline,
    color: colors.text,
    textAlign: 'center',
    fontFamily: fontFamily[700],
    fontSize: 17,
  },
  remove: { marginRight: -13 },
});
