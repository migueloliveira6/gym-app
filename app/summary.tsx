import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { WorkoutRecord } from '@/db/repos/workouts';
import { estimateE1rm } from '@/domain/e1rm';
import { formatKg } from '@/domain/format';
import type { RankUp } from '@/domain/rankView';
import { scoreOfStep, STEP_NAMES, stepOf } from '@/domain/ranks';
import { RANKED_NAMES } from '@/domain/standards';
import { useActiveWorkout } from '@/state/useActiveWorkout';
import { Button } from '@/ui/controls';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { count } from '@/ui/labels';
import { Text } from '@/ui/Text';
import { colors, levelColors } from '@/ui/theme';
import { WorkoutStats } from '@/ui/WorkoutStats';

const upName = (up: RankUp) => (up.key === 'overall' ? 'Geral' : RANKED_NAMES[up.key]);

/** End-of-workout summary, shown right after finishing. The best news is the headline. */
export default function SummaryScreen() {
  const summary = useActiveWorkout((s) => s.lastSummary);
  const ups = useActiveWorkout((s) => s.lastRankUps);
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
      >
        {goHome}
      </HalvesScroll>
    );
  }

  const [best, ...otherUps] = ups; // the overall rank comes first
  const { records } = summary;
  const finished = `${summary.name} terminado`;
  const plain = !best && records.length === 0;

  return (
    <HalvesScroll
      bar={<TopBar title={plain ? 'Resumo' : finished} />}
      top={
        <View style={styles.top}>
          {best && (
            <>
              <Text size={17} weight={600} color={colors.sageMuted}>
                {best.key === 'overall' ? 'Subiste a' : `${upName(best)} subiu a`}
              </Text>
              <Headline size={60}>{STEP_NAMES[best.to]}</Headline>
            </>
          )}
          {!best && !plain && (
            <>
              <Text size={17} weight={600} color={colors.sageMuted}>
                Bateste
              </Text>
              <Headline size={60}>{count(records.length, 'recorde', 'recordes')}</Headline>
            </>
          )}
          {plain && <Headline size={44}>{finished}</Headline>}
          <WorkoutStats {...summary} />
        </View>
      }
    >
      {otherUps.length > 0 && (
        <Section title="Subidas de rank">
          {otherUps.map((up) => (
            <RankUpRow key={up.key} up={up} />
          ))}
        </Section>
      )}
      <Section title="Recordes">
        {records.length === 0 ? (
          <Text color={colors.textMuted}>Nenhum recorde desta vez.</Text>
        ) : (
          records.map((r) => <RecordRow key={`${r.setId}-${r.kind}`} record={r} />)
        )}
      </Section>
      <View style={styles.space} />
      {goHome}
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

function RankUpRow({ up }: { up: RankUp }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${upName(up)}: de ${STEP_NAMES[up.from]} para ${STEP_NAMES[up.to]}`}>
      <Text weight={600} style={styles.rowText}>
        {upName(up)}
      </Text>
      <Text color={colors.textMuted}>{`${STEP_NAMES[up.from]} →`}</Text>
      <Text size={20} weight={800} color={levelColors[stepOf(scoreOfStep(up.to)).level]}>
        {STEP_NAMES[up.to]}
      </Text>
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
  space: { flexGrow: 1 },
});
