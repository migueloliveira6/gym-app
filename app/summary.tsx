import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import type { WorkoutRecord } from '@/db/repos/workouts';
import { estimateE1rm } from '@/domain/e1rm';
import { formatDuration, formatKg } from '@/domain/format';
import type { RankUp } from '@/domain/rankView';
import { LEVEL_NAMES } from '@/domain/ranks';
import { RANKED_NAMES } from '@/domain/standards';
import { useActiveWorkout } from '@/state/useActiveWorkout';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, spacing, tabularNums } from '@/ui/theme';

/** End-of-workout summary, shown right after finishing. */
export default function SummaryScreen() {
  const summary = useActiveWorkout((s) => s.lastSummary);
  const ups = useActiveWorkout((s) => s.lastRankUps);
  const home = () => router.replace('/');

  if (!summary) {
    return (
      <Screen title="Resumo">
        <Text style={styles.muted}>Não há nenhum treino acabado de terminar.</Text>
        <Button label="Voltar ao início" onPress={home} />
      </Screen>
    );
  }

  return (
    <Screen title="Treino terminado">
      <Text style={styles.name}>{summary.name}</Text>
      <View style={styles.stats}>
        <Stat label="Duração" value={formatDuration(summary.durationSeconds)} />
        <Stat label="Volume" value={`${formatKg(summary.volumeKg)} kg`} />
        <Stat label="Séries" value={String(summary.setCount)} />
        <Stat label="Exercícios" value={String(summary.exerciseCount)} />
      </View>

      <Text style={styles.section}>Recordes</Text>
      {summary.records.length === 0 ? (
        <Text style={styles.muted}>Nenhum recorde novo desta vez.</Text>
      ) : (
        summary.records.map((r) => <RecordLine key={`${r.setId}-${r.kind}`} record={r} />)
      )}

      {ups.length > 0 && (
        <>
          <Text style={styles.section}>Subidas de rank</Text>
          {ups.map((up) => (
            <RankUpLine key={up.key} up={up} />
          ))}
        </>
      )}

      <View style={styles.spacer} />
      <Button label="Voltar ao início" onPress={home} />
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, tabularNums]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function RankUpLine({ up }: { up: RankUp }) {
  const name = up.key === 'overall' ? 'Geral' : RANKED_NAMES[up.key];
  return (
    <View style={styles.record}>
      <Text style={styles.recordWhat}>{`${name}: ${LEVEL_NAMES[up.from]} → ${LEVEL_NAMES[up.to]}`}</Text>
    </View>
  );
}

function RecordLine({ record }: { record: WorkoutRecord }) {
  const what =
    record.kind === 'heaviest'
      ? `Peso máximo: ${formatKg(record.weightKg)} kg × ${record.reps}`
      : `1RM estimado: ${formatKg(estimateE1rm(record.weightKg, record.reps) ?? 0)} kg`;
  return (
    <View style={styles.record}>
      <Text style={styles.recordExercise}>{record.exerciseName}</Text>
      <Text style={[styles.recordWhat, tabularNums]}>🏅 {what}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { color: colors.textMuted, fontSize: 17 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: 2 },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '700' },
  statLabel: { color: colors.textMuted, fontSize: 13 },
  section: { color: colors.text, fontSize: 20, fontWeight: '600', marginTop: spacing.sm },
  muted: { color: colors.textMuted, fontSize: 15 },
  record: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.md, gap: 2 },
  recordExercise: { color: colors.text, fontSize: 15, fontWeight: '600' },
  recordWhat: { color: colors.accent, fontSize: 15 },
  spacer: { flex: 1 },
});
