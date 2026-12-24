import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { createExercise } from '@/db/repos/exercises';
import type { RankedKey } from '@/domain/standards';
import { ChipPicker, TextButton } from '@/ui/controls';
import { goBack } from '@/ui/goBack';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { EQUIPMENT_OPTIONS, MUSCLE_OPTIONS, RANKED_LABELS } from '@/ui/labels';
import { NameInput } from '@/ui/NameInput';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';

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
  const saving = useRef(false);

  async function save() {
    if (saving.current) return;
    if (!muscle) {
      setError('Escolhe o músculo principal.');
      return;
    }
    saving.current = true;
    try {
      await createExercise(db, {
        name,
        muscleGroup: muscle,
        equipment: equipment ?? undefined,
        rankedKey: (rankedKey as RankedKey | null) ?? undefined,
      });
      goBack('/exercises');
    } catch (e) {
      setError(ERRORS[(e as Error).message] ?? 'Não foi possível guardar o exercício.');
      saving.current = false;
    }
  }

  return (
    <HalvesScroll
      bar={
        <TopBar
          back
          title="Novo exercício"
          actions={
            <View style={styles.save}>
              <TextButton label="Guardar" color={colors.ink} onPress={save} />
            </View>
          }
        />
      }
      top={
        <>
          <NameInput
            accessibilityLabel="Nome"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setError(null);
            }}
            placeholder="Nome"
            autoFocus
          />
          <Text color={error ? colors.dangerOnSage : colors.sageMuted} weight={error ? 700 : 500} style={styles.message} accessibilityLiveRegion="polite">
            {error ?? 'Por exemplo, hip thrust na máquina'}
          </Text>
        </>
      }
    >
      <Section title="Músculo principal" first>
        <ChipPicker options={MUSCLE_OPTIONS} value={muscle} onChange={(m) => (setMuscle(m), setError(null))} wrap required />
      </Section>
      <Section title="Equipamento" optional>
        <ChipPicker options={EQUIPMENT_OPTIONS} value={equipment} onChange={setEquipment} wrap />
      </Section>
      <Section title="Conta para o rank de" optional>
        <ChipPicker options={RANKED_OPTIONS} value={rankedKey} onChange={setRankedKey} wrap />
      </Section>
    </HalvesScroll>
  );
}

function Section({ title, optional, first, children }: { title: string; optional?: boolean; first?: boolean; children: ReactNode }) {
  return (
    <View style={!first && styles.section}>
      <View style={styles.sectionTitle}>
        <Text size={17} weight={700}>
          {title}
        </Text>
        {optional && (
          <Text size={14} color={colors.textMuted}>
            opcional
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  save: { marginRight: 6 },
  message: { marginTop: 8 },
  section: { marginTop: 18 },
  sectionTitle: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
});
