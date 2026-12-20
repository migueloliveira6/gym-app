import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listExercises, type Exercise } from '@/db/repos/exercises';
import { Button, ChipPicker } from '@/ui/controls';
import { EQUIPMENT_LABELS, equipmentLabel, MUSCLE_LABELS, muscleLabel, sortedOptions } from '@/ui/labels';
import { Screen } from '@/ui/Screen';
import { colors, spacing, touchTarget } from '@/ui/theme';

const MUSCLE_OPTIONS = sortedOptions(MUSCLE_LABELS);
const EQUIPMENT_OPTIONS = sortedOptions(EQUIPMENT_LABELS);

export default function ExercisesScreen() {
  const db = useDb();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  // Reloads on every filter change and whenever the tab comes back into view (e.g. after creating one).
  useFocusEffect(
    useCallback(() => {
      let current = true;
      listExercises(db, { query, muscleGroup: muscle ?? undefined, equipment: equipment ?? undefined }).then(
        (rows) => current && setExercises(rows),
      );
      return () => {
        current = false;
      };
    }, [db, query, muscle, equipment]),
  );

  return (
    <Screen title="Exercícios">
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Pesquisar exercícios"
        placeholderTextColor={colors.textMuted}
        style={styles.search}
        autoCorrect={false}
      />
      <View style={styles.filters}>
        <ChipPicker options={MUSCLE_OPTIONS} value={muscle} onChange={setMuscle} />
        <ChipPicker options={EQUIPMENT_OPTIONS} value={equipment} onChange={setEquipment} />
      </View>
      <FlatList
        data={exercises}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <ExerciseRow exercise={item} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={<Text style={styles.empty}>Nenhum exercício encontrado.</Text>}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
      />
      <Button label="Novo exercício" onPress={() => router.push('/exercise/new')} />
    </Screen>
  );
}

function ExerciseRow({ exercise }: { exercise: Exercise }) {
  const subtitle = [muscleLabel(exercise.muscleGroup), exercise.equipment && equipmentLabel(exercise.equipment)]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={exercise.name}
      onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: exercise.id } })}
      style={styles.row}
    >
      <Text style={styles.name}>{exercise.name}</Text>
      <Text style={styles.subtitle}>
        {subtitle}
        {exercise.isCustom ? '  ·  Personalizado' : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: touchTarget,
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  filters: { gap: spacing.sm },
  list: { flex: 1 },
  row: { minHeight: touchTarget, paddingVertical: spacing.sm, justifyContent: 'center' },
  name: { color: colors.text, fontSize: 16 },
  subtitle: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
});
