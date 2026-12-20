import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { useDb } from '@/db/DbContext';
import { createExercise } from '@/db/repos/exercises';
import type { RankedKey } from '@/domain/standards';
import { Button, ChipPicker } from '@/ui/controls';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, RANKED_LABELS, sortedOptions } from '@/ui/labels';
import { colors, spacing, touchTarget } from '@/ui/theme';

const MUSCLE_OPTIONS = sortedOptions(MUSCLE_LABELS);
const EQUIPMENT_OPTIONS = sortedOptions(EQUIPMENT_LABELS);
const RANKED_OPTIONS = Object.entries(RANKED_LABELS) as [RankedKey, string][];

const ERRORS: Record<string, string> = {
  exercise_name_taken: 'Já existe um exercício com esse nome.',
  invalid_name: 'Escreve um nome.',
};

export default function NewExerciseScreen() {
  const db = useDb();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [rankedKey, setRankedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!muscle) {
      setError('Escolhe o músculo principal.');
      return;
    }
    setSaving(true);
    try {
      await createExercise(db, {
        name,
        muscleGroup: muscle,
        equipment: equipment ?? undefined,
        rankedKey: (rankedKey as RankedKey | null) ?? undefined,
      });
      router.back();
    } catch (e) {
      setError(ERRORS[(e as Error).message] ?? 'Não foi possível guardar o exercício.');
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Nome</Text>
      <TextInput
        accessibilityLabel="Nome"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        placeholder="Ex.: Hip thrust na máquina"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        autoFocus
      />

      <Text style={styles.label}>Músculo principal</Text>
      <ChipPicker options={MUSCLE_OPTIONS} value={muscle} onChange={(m) => (setMuscle(m), setError(null))} wrap required />

      <Text style={styles.label}>Equipamento (opcional)</Text>
      <ChipPicker options={EQUIPMENT_OPTIONS} value={equipment} onChange={setEquipment} wrap />

      <Text style={styles.label}>Conta para o rank de (opcional)</Text>
      <ChipPicker options={RANKED_OPTIONS} value={rankedKey} onChange={setRankedKey} wrap />

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Button label="Guardar" onPress={save} disabled={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
  label: { color: colors.textMuted, fontSize: 14, marginTop: spacing.sm },
  input: {
    minHeight: touchTarget,
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  error: { color: colors.danger, fontSize: 15, marginTop: spacing.sm },
});
