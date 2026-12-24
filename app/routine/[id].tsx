import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { newId } from '@/db/ids';
import type { Exercise } from '@/db/repos/exercises';
import { createRoutine, deleteRoutine, getRoutine, updateRoutine, type RoutineItemInput } from '@/db/repos/routines';
import { formatDuration } from '@/domain/format';
import { showAlert } from '@/ui/alert';
import { Button, Stepper } from '@/ui/controls';
import { ExercisePicker } from '@/ui/ExercisePicker';
import { colors, spacing, touchTarget } from '@/ui/theme';

type EditorItem = RoutineItemInput & { key: string; exerciseName: string };

const NEW_ITEM_DEFAULTS = { targetSets: 3, targetReps: 10, restSeconds: 90 };

/** Edits the routine with this id, or creates one when the id is "new". */
export default function RoutineEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const db = useDb();
  const [name, setName] = useState('');
  const [items, setItems] = useState<EditorItem[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    getRoutine(db, id).then((routine) => {
      if (routine) {
        setName(routine.name);
        setItems(routine.items.map(({ id: key, position: _position, ...item }) => ({ key, ...item })));
      }
      setLoaded(true);
    });
  }, [db, id, isNew]);

  const update = (key: string, patch: Partial<EditorItem>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const move = (index: number, by: -1 | 1) =>
    setItems((current) => {
      const target = index + by;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  function add(exercise: Exercise) {
    setPicking(false);
    setItems((current) => [
      ...current,
      { key: newId(), exerciseId: exercise.id, exerciseName: exercise.name, ...NEW_ITEM_DEFAULTS },
    ]);
  }

  async function save() {
    if (name.trim() === '') {
      setError('Dá um nome à rotina.');
      return;
    }
    const input = {
      name,
      items: items.map(({ exerciseId, targetSets, targetReps, restSeconds }) => ({ exerciseId, targetSets, targetReps, restSeconds })),
    };
    try {
      if (isNew) await createRoutine(db, input);
      else await updateRoutine(db, id, input);
      router.back();
    } catch {
      setError('Não foi possível guardar a rotina.');
    }
  }

  function confirmDelete() {
    showAlert('Apagar rotina?', 'Os treinos já feitos com esta rotina ficam no histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await deleteRoutine(db, id);
          router.back();
        },
      },
    ]);
  }

  if (!loaded) return <View style={styles.screen} />;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          accessibilityLabel="Nome da rotina"
          value={name}
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
          placeholder="Nome da rotina"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        {items.map((item, index) => (
          <View key={item.key} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{item.exerciseName}</Text>
              <SymbolButton label={`Subir ${item.exerciseName}`} symbol="↑" onPress={() => move(index, -1)} />
              <SymbolButton label={`Descer ${item.exerciseName}`} symbol="↓" onPress={() => move(index, 1)} />
              <SymbolButton
                label={`Remover ${item.exerciseName}`}
                symbol="✕"
                onPress={() => setItems((current) => current.filter((i) => i.key !== item.key))}
              />
            </View>
            <View style={styles.steppers}>
              <Stepper
                label="Séries"
                name={item.exerciseName}
                value={item.targetSets}
                min={1}
                max={20}
                onChange={(targetSets) => update(item.key, { targetSets })}
              />
              <Stepper
                label="Reps"
                name={item.exerciseName}
                value={item.targetReps}
                min={1}
                max={100}
                onChange={(targetReps) => update(item.key, { targetReps })}
              />
              <Stepper
                label="Descanso"
                name={item.exerciseName}
                value={item.restSeconds}
                min={0}
                max={600}
                step={15}
                format={formatDuration}
                onChange={(restSeconds) => update(item.key, { restSeconds })}
              />
            </View>
          </View>
        ))}

        <Button label="Adicionar exercício" variant="secondary" onPress={() => setPicking(true)} />
        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button label="Guardar" onPress={save} />
        {!isNew && <Button label="Apagar rotina" variant="danger" onPress={confirmDelete} />}
      </ScrollView>
      <ExercisePicker visible={picking} onPick={add} onClose={() => setPicking(false)} filters />
    </View>
  );
}

function SymbolButton({ label, symbol, onPress }: { label: string; symbol: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Text style={styles.iconText}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  input: {
    minHeight: touchTarget,
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    fontSize: 17,
  },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: spacing.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cardTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  steppers: { flexDirection: 'row', gap: spacing.sm },
  iconButton: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: colors.textMuted, fontSize: 20 },
  error: { color: colors.danger, fontSize: 15 },
});
