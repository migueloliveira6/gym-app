import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { MAX_REPS, MAX_WEIGHT_KG, type ActiveExercise, type ActiveSet } from '@/db/repos/workouts';
import { formatDuration, formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { remainingSeconds } from '@/services/restTimer';
import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { showAlert } from '@/ui/alert';
import { Button } from '@/ui/controls';
import { ExercisePicker } from '@/ui/ExercisePicker';
import { colors, spacing, tabularNums, touchTarget } from '@/ui/theme';

/** Keeps the screen from sleeping while it is mounted (only while an active workout is shown). */
function KeepScreenOn() {
  // On the web the wake lock may be unavailable; then the screen just follows the browser.
  useKeepAwake('active-workout', { suppressDeactivateWarnings: true });
  return null;
}

const BODYWEIGHT_EQUIPMENT = 'body only';
const WEIGHT_RANGE_MESSAGE = `O peso tem de estar entre 0 e ${MAX_WEIGHT_KG} kg.`;
const REPS_RANGE_MESSAGE = `As reps têm de ser um número inteiro entre 1 e ${MAX_REPS}.`;

type Previous = { weightKg: number; reps: number };

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useActiveWorkoutStore();
  const workout = useActiveWorkout((s) => s.workout);
  const previous = useActiveWorkout((s) => s.previous);
  const restEndsAt = useActiveWorkout((s) => s.restEndsAt);
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    store
      .getState()
      .load()
      .finally(() => setLoaded(true));
  }, [store, id]);

  if (!loaded) return <View style={styles.screen} />;
  if (!workout || workout.id !== id) {
    return (
      <View style={[styles.screen, styles.ended]}>
        <Text style={styles.endedText}>Este treino já não está ativo.</Text>
        <Button label="Voltar ao início" onPress={() => router.replace('/')} />
      </View>
    );
  }

  const hasCompletedSet = workout.exercises.some((e) => e.sets.some((s) => s.completedAt));

  function confirmFinish() {
    const message = hasCompletedSet
      ? 'As séries por concluir não ficam guardadas.'
      : 'Ainda não concluíste nenhuma série: terminar agora apaga este treino.';
    showAlert('Terminar treino?', message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Terminar',
        style: 'default',
        onPress: async () => {
          const summary = await store.getState().finish();
          router.replace(summary ? '/summary' : '/');
        },
      },
    ]);
  }

  function confirmDiscard() {
    showAlert('Descartar treino?', 'Perdes todas as séries deste treino.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: async () => {
          await store.getState().discard();
          router.replace('/');
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <KeepScreenOn />
      <ScrollView
        contentContainerStyle={[styles.content, restEndsAt !== null && styles.contentWithRest]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {workout.name}
          </Text>
          <Elapsed startedAt={workout.startedAt} />
        </View>

        {workout.exercises.map((exercise, index) => (
          <ExerciseBlock
            key={exercise.id}
            exercise={exercise}
            previous={previous[exercise.exerciseId] ?? []}
            isFirst={index === 0}
            isLast={index === workout.exercises.length - 1}
          />
        ))}

        <Button label="Adicionar exercício" variant="secondary" onPress={() => setPicking(true)} />
        <Button label="Terminar treino" onPress={confirmFinish} />
        <Button label="Descartar treino" variant="danger" onPress={confirmDiscard} />
      </ScrollView>
      {restEndsAt !== null && <RestBar endsAt={restEndsAt} />}
      <ExercisePicker
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={(exercise) => {
          setPicking(false);
          store.getState().addExercise(exercise.id);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function Elapsed({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Text style={[styles.elapsed, tabularNums]} accessibilityLabel="Tempo de treino">
      {formatDuration((now - Date.parse(startedAt)) / 1000)}
    </Text>
  );
}

/** Countdown pinned to the bottom of the screen, within thumb reach. Hides itself at zero. */
function RestBar({ endsAt }: { endsAt: number }) {
  const actions = useActiveWorkoutStore().getState();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const left = remainingSeconds(endsAt, now);
  if (left === 0) return null;
  return (
    <View style={styles.restBar}>
      <IconButton label="Menos 15 segundos de descanso" symbol="−15" onPress={() => actions.adjustRest(-15)} />
      <View style={styles.restCenter}>
        <Text style={styles.restLabel}>Descanso</Text>
        <Text style={[styles.restTime, tabularNums]}>{formatDuration(left)}</Text>
      </View>
      <IconButton label="Mais 15 segundos de descanso" symbol="+15" onPress={() => actions.adjustRest(15)} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Saltar descanso"
        onPress={() => actions.skipRest()}
        style={styles.restSkip}
      >
        <Text style={styles.restSkipText}>Saltar</Text>
      </Pressable>
    </View>
  );
}

function ExerciseBlock({
  exercise,
  previous,
  isFirst,
  isLast,
}: {
  exercise: ActiveExercise;
  previous: Previous[];
  isFirst: boolean;
  isLast: boolean;
}) {
  const store = useActiveWorkoutStore();
  const actions = store.getState();
  const [note, setNote] = useState(exercise.note ?? '');
  const name = exercise.exerciseName;

  function confirmRemove() {
    showAlert(`Remover ${name}?`, 'As séries deste exercício neste treino são apagadas.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => actions.removeExercise(exercise.id) },
    ]);
  }

  let workingNumber = 0;
  return (
    <View style={styles.block}>
      <View style={styles.blockHeader}>
        <Text style={styles.blockTitle}>{name}</Text>
        {!isFirst && <IconButton label={`Subir ${name}`} symbol="↑" onPress={() => actions.moveExercise(exercise.id, -1)} />}
        {!isLast && <IconButton label={`Descer ${name}`} symbol="↓" onPress={() => actions.moveExercise(exercise.id, 1)} />}
        <IconButton label={`Remover ${name}`} symbol="✕" onPress={confirmRemove} />
      </View>
      <TextInput
        accessibilityLabel={`Nota, ${name}`}
        value={note}
        onChangeText={(text) => {
          setNote(text);
          actions.updateNote(exercise.id, text);
        }}
        placeholder="Nota"
        placeholderTextColor={colors.textMuted}
        style={styles.note}
      />
      <View style={styles.columns}>
        <Text style={[styles.columnLabel, styles.colSet]}>Série</Text>
        <Text style={[styles.columnLabel, styles.colPrevious]}>Anterior</Text>
        <Text style={[styles.columnLabel, styles.colInput]}>kg</Text>
        <Text style={[styles.columnLabel, styles.colInput]}>Reps</Text>
        <View style={styles.colCheck} />
      </View>
      {exercise.sets.map((set, index) => {
        if (!set.isWarmup) workingNumber++;
        return (
          <SetRow
            key={set.id}
            set={set}
            number={index + 1}
            shownAs={set.isWarmup ? 'A' : String(workingNumber)}
            exercise={exercise}
            previous={previous[index]}
          />
        );
      })}
      <Button
        label="Adicionar série"
        accessibilityLabel={`Adicionar série, ${name}`}
        variant="secondary"
        onPress={() => actions.addSet(exercise.id)}
      />
    </View>
  );
}

type FieldState = 'ok' | 'missing' | 'invalid';

const toText = (value: number) => (value ? formatKg(value) : '');

function SetRow({
  set,
  number,
  shownAs,
  exercise,
  previous,
}: {
  set: ActiveSet;
  number: number;
  shownAs: string;
  exercise: ActiveExercise;
  previous: Previous | undefined;
}) {
  const actions = useActiveWorkoutStore().getState();
  const [weightText, setWeightText] = useState(toText(set.weightKg));
  const [repsText, setRepsText] = useState(toText(set.reps));
  const [weightState, setWeightState] = useState<FieldState>('ok');
  const [repsState, setRepsState] = useState<FieldState>('ok');
  const bodyweight = exercise.equipment === BODYWEIGHT_EQUIPMENT;
  const done = set.completedAt !== null;
  const where = `série ${number}, ${exercise.exerciseName}`;

  // Values can change from outside the row (e.g. "Anterior" tap); keep the text in step.
  useEffect(() => {
    setWeightText((text) => (parseDecimal(text) === set.weightKg ? text : toText(set.weightKg)));
  }, [set.weightKg]);
  useEffect(() => {
    setRepsText((text) => (parseDecimal(text) === set.reps ? text : toText(set.reps)));
  }, [set.reps]);

  const weightOk = (v: number | null) => v !== null && v <= MAX_WEIGHT_KG;
  const repsOk = (v: number | null) => v !== null && Number.isInteger(v) && v <= MAX_REPS;

  function changeWeight(text: string) {
    setWeightText(text);
    const value = parseDecimal(text);
    if (value === null) return setWeightState('ok');
    if (!weightOk(value)) return setWeightState('invalid');
    setWeightState('ok');
    if (value !== set.weightKg) actions.updateSet(set.id, { weightKg: value }).catch(() => setWeightState('invalid'));
  }

  function changeReps(text: string) {
    setRepsText(text);
    const value = parseDecimal(text);
    if (value === null) return setRepsState('ok');
    if (!repsOk(value)) return setRepsState('invalid');
    setRepsState('ok');
    if (value !== set.reps) actions.updateSet(set.id, { reps: value }).catch(() => setRepsState('invalid'));
  }

  async function toggleDone() {
    if (done) return actions.uncompleteSet(set.id);
    const weight = parseDecimal(weightText);
    const reps = parseDecimal(repsText);
    const weightMissing = bodyweight ? weight !== null && !weightOk(weight) : !weightOk(weight) || !weight;
    const repsMissing = !repsOk(reps) || !reps;
    setWeightState(weightMissing ? 'missing' : 'ok');
    setRepsState(repsMissing ? 'missing' : 'ok');
    if (weightMissing || repsMissing) return;
    await actions.updateSet(set.id, { weightKg: weight ?? 0, reps: reps as number });
    await actions.completeSet(set.id);
  }

  function usePrevious() {
    if (!previous) return;
    setWeightState('ok');
    setRepsState('ok');
    actions.updateSet(set.id, { weightKg: previous.weightKg, reps: previous.reps });
  }

  function showOptions() {
    showAlert(`Série ${number}`, undefined, [
      {
        text: set.isWarmup ? 'Série normal' : 'Aquecimento',
        onPress: () => actions.updateSet(set.id, { isWarmup: !set.isWarmup }),
      },
      { text: 'Remover série', style: 'destructive', onPress: () => actions.removeSet(set.id) },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  const message =
    weightState === 'invalid' ? WEIGHT_RANGE_MESSAGE : repsState === 'invalid' ? REPS_RANGE_MESSAGE : null;

  return (
    <View>
      <View style={[styles.setRow, done && styles.setRowDone]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Série ${number}, ${exercise.exerciseName}`}
          accessibilityHint="Aquecimento ou remover"
          onPress={showOptions}
          style={styles.colSet}
        >
          <Text style={[styles.setNumber, set.isWarmup && styles.warmup]}>{shownAs}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={previous ? `Usar anterior, ${where}` : `Sem anterior, ${where}`}
          onPress={usePrevious}
          disabled={!previous || done}
          style={styles.colPrevious}
        >
          <Text style={[styles.previous, tabularNums]}>
            {previous ? `${formatKg(previous.weightKg)} × ${previous.reps}` : '—'}
          </Text>
        </Pressable>
        <TextInput
          accessibilityLabel={`kg, ${where}${weightState === 'missing' ? ' (em falta)' : ''}`}
          value={weightText}
          onChangeText={changeWeight}
          keyboardType="decimal-pad"
          placeholder={previous ? formatKg(previous.weightKg) : bodyweight ? '0' : ''}
          placeholderTextColor={colors.textMuted}
          editable={!done}
          selectTextOnFocus
          style={[styles.input, styles.colInput, tabularNums, weightState !== 'ok' && styles.inputError]}
        />
        <TextInput
          accessibilityLabel={`Reps, ${where}${repsState === 'missing' ? ' (em falta)' : ''}`}
          value={repsText}
          onChangeText={changeReps}
          keyboardType="number-pad"
          placeholder={previous ? String(previous.reps) : ''}
          placeholderTextColor={colors.textMuted}
          editable={!done}
          selectTextOnFocus
          style={[styles.input, styles.colInput, tabularNums, repsState !== 'ok' && styles.inputError]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${done ? 'Desfazer' : 'Concluir'} ${where}`}
          accessibilityState={{ checked: done }}
          onPress={toggleDone}
          style={[styles.check, styles.colCheck, done && styles.checkDone]}
        >
          <Text style={[styles.checkText, done && styles.checkTextDone]}>✓</Text>
        </Pressable>
      </View>
      {message && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

function IconButton({ label, symbol, onPress }: { label: string; symbol: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Text style={styles.iconText}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  contentWithRest: { paddingBottom: spacing.xl * 2 + 80 },
  restBar: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 16,
    padding: spacing.sm,
  },
  restCenter: { flex: 1, alignItems: 'center' },
  restLabel: { color: colors.textMuted, fontSize: 12 },
  restTime: { color: colors.accent, fontSize: 30, fontWeight: '700' },
  restSkip: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    backgroundColor: colors.accent,
    justifyContent: 'center',
  },
  restSkipText: { color: colors.background, fontSize: 16, fontWeight: '700' },
  ended: { justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  endedText: { color: colors.text, fontSize: 17, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', flex: 1 },
  elapsed: { color: colors.accent, fontSize: 20, fontWeight: '600' },
  block: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.sm, gap: spacing.xs },
  blockHeader: { flexDirection: 'row', alignItems: 'center' },
  blockTitle: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '600', paddingLeft: spacing.xs },
  note: { color: colors.text, fontSize: 14, paddingHorizontal: spacing.xs, minHeight: 36 },
  columns: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  columnLabel: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  colSet: { width: 44, alignItems: 'center', justifyContent: 'center' },
  colPrevious: { flex: 1.3, alignItems: 'center', justifyContent: 'center' },
  colInput: { flex: 1 },
  colCheck: { width: touchTarget },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTarget + 4,
    borderRadius: 10,
    paddingVertical: 2,
  },
  setRowDone: { backgroundColor: '#14301F' },
  setNumber: { color: colors.text, fontSize: 16, fontWeight: '600', minHeight: touchTarget, textAlignVertical: 'center', lineHeight: touchTarget },
  warmup: { color: '#FBBF24' },
  previous: { color: colors.textMuted, fontSize: 14, minHeight: touchTarget, lineHeight: touchTarget },
  input: {
    minHeight: touchTarget,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 18,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputError: { borderColor: colors.danger },
  check: { height: touchTarget, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.accent },
  checkText: { color: colors.textMuted, fontSize: 20, fontWeight: '700' },
  checkTextDone: { color: colors.background },
  message: { color: colors.danger, fontSize: 13, paddingLeft: 48 },
  iconButton: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: colors.textMuted, fontSize: 20 },
});
