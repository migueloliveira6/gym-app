import { router } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import type { WorkoutRecord } from '@/db/repos/workouts';
import { estimateE1rm } from '@/domain/e1rm';
import { formatKg } from '@/domain/format';
import { STEP_NAMES } from '@/domain/ranks';
import { workoutRanks } from '@/domain/rankView';
import { useActiveWorkout } from '@/state/useActiveWorkout';
import { Button } from '@/ui/controls';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { count } from '@/ui/labels';
import { RANKS_MISSING, WorkoutRankList } from '@/ui/Rank';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';
import { WorkoutStats } from '@/ui/WorkoutStats';

/** End-of-workout summary, shown right after finishing. The best news is the headline, then the rank of each exercise. */
export default function SummaryScreen() {
  const summary = useActiveWorkout((s) => s.lastSummary);
  const db = useDb();
  const workoutId = summary?.workoutId;
  // Loaded on focus: whoever goes to the settings for a missing bodyweight finds the ranks on the way back.
  const ranks = useFocusData(useCallback(async () => (workoutId ? workoutRanks(db, workoutId) : null), [db, workoutId]));
  const goHome = <Button label="Voltar ao início" onPress={() => router.replace('/')} />;

  if (!summary) {
    return (
      <HalvesScroll
        bar={<TopBar title="Resumo" />}
        top={
          <Text size={32} weight={800} color={colors.ink}>
            Não há nenhum treino acabado de terminar.
          </Text>
        }
        footer={goHome}
      >
        {null}
      </HalvesScroll>
    );
  }

  const best = ranks?.status === 'ok' ? ranks.best : null;
  const { records } = summary;
  const finished = `${summary.name} terminado`;
  const plain = !best && records.length === 0;
  const loading = ranks === null; // an instant, so the headline doesn't change in front of you

  return (
    <HalvesScroll
      bar={<TopBar title={plain ? 'Resumo' : finished} />}
      top={
        <View style={styles.top}>
          {!loading && best && (
            <>
              <Text size={17} weight={600} color={colors.sageMuted}>
                {best.key === 'overall' ? 'Subiste a' : `${best.name} subiu a`}
              </Text>
              <Headline size={52}>{STEP_NAMES[best.to]}</Headline>
            </>
          )}
          {!loading && !best && !plain && (
            <>
              <Text size={17} weight={600} color={colors.sageMuted}>
                Bateste
              </Text>
              <Headline size={60}>{count(records.length, 'recorde', 'recordes')}</Headline>
            </>
          )}
          {!loading && plain && <Headline size={44}>{finished}</Headline>}
          <WorkoutStats {...summary} />
        </View>
      }
      footer={goHome}
    >
      {ranks && (
        <Section title="Ranks deste treino">
          {ranks.status === 'ok' ? (
            <WorkoutRankList {...ranks} />
          ) : (
            <>
              <Text color={colors.textMuted}>{RANKS_MISSING[ranks.status]}</Text>
              <Button label="Abrir definições" variant="secondary" onPress={() => router.push('/settings')} />
            </>
          )}
        </Section>
      )}
      <Section title="Recordes">
        {records.length === 0 ? (
          <Text color={colors.textMuted}>Nenhum recorde desta vez.</Text>
        ) : (
          records.map((r) => <RecordRow key={`${r.setId}-${r.kind}`} record={r} />)
        )}
      </Section>
    </HalvesScroll>
  );
}

function Headline({ size, children }: { size: number; children: string }) {
  return (
    <Text size={size} weight={800} color={colors.ink} accessibilityRole="header" adjustsFontSizeToFit numberOfLines={size > 50 ? 1 : 3}>
      {children}
    </Text>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text size={20} weight={700} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function RecordRow({ record }: { record: WorkoutRecord }) {
  const heaviest = record.kind === 'heaviest';
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text weight={600} numberOfLines={1}>
          {record.exerciseName}
        </Text>
        <Text size={14} color={colors.textMuted}>
          {heaviest ? 'Peso máximo' : '1RM estimado'}
        </Text>
      </View>
      <Text size={20} weight={800} color={colors.sage} tabular>
        {heaviest
          ? `${formatKg(record.weightKg)} kg × ${record.reps}`
          : `${formatKg(estimateE1rm(record.weightKg, record.reps) ?? 0)} kg`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 250, justifyContent: 'center' },
  section: { gap: 10, paddingBottom: 24 },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1 },
});
