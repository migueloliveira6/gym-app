import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { archiveExercise, getExercise, type Exercise } from '@/db/repos/exercises';
import { bestE1rmBySession, exerciseHistory, exerciseSessions, type ExerciseSession } from '@/db/repos/history';
import { formatLisbonDate, formatShortDay } from '@/domain/dates';
import { formatKg } from '@/domain/format';
import { computeRanks } from '@/domain/rankView';
import { bestMarks, type BestMarks } from '@/domain/records';
import { RANKED_NAMES } from '@/domain/standards';
import { showAlert } from '@/ui/alert';
import { Button } from '@/ui/controls';
import { equipmentLabel, muscleLabel } from '@/ui/labels';
import { LineChart } from '@/ui/LineChart';
import { colors, spacing, tabularNums } from '@/ui/theme';

type Data = {
  exercise: Exercise;
  marks: BestMarks;
  chart: { date: string; e1rm: number }[];
  sessions: ExerciseSession[];
  /** "Rank de Supino: Ouro" for an exercise linked to a ranked lift, when ranks can be computed. */
  rank: string | null;
};

/** One exercise: best marks with their dates, e1RM over time, and past sessions. */
export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const [data, setData] = useState<Data | null | undefined>(undefined);

  const reload = useCallback(async () => {
    const exercise = await getExercise(db, id);
    if (!exercise) return setData(null);
    const [sets, chart, sessions, ranks] = await Promise.all([
      exerciseHistory(db, id),
      bestE1rmBySession(db, id),
      exerciseSessions(db, id),
      exercise.rankedKey ? computeRanks(db) : null,
    ]);
    let rank: string | null = null;
    if (exercise.rankedKey && ranks?.status === 'ok') {
      const lift = ranks.lifts.find((l) => l.key === exercise.rankedKey);
      if (lift) rank = `Rank de ${RANKED_NAMES[lift.key]}: ${lift.level.name}`;
    }
    setData({ exercise, marks: bestMarks(sets), chart, sessions, rank });
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (data === undefined) return <View style={styles.screen} />;
  if (data === null) {
    return (
      <View style={[styles.screen, styles.content]}>
        <Text style={styles.muted}>Este exercício não existe.</Text>
      </View>
    );
  }

  const { exercise, marks, chart, sessions, rank } = data;
  const subtitle = [muscleLabel(exercise.muscleGroup), exercise.equipment && equipmentLabel(exercise.equipment)]
    .filter(Boolean)
    .join(' · ');

  function confirmArchive() {
    showAlert(
      'Arquivar exercício?',
      'Deixa de aparecer na biblioteca e quando escolhes exercícios. O histórico e os recordes mantêm-se.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Arquivar',
          style: 'destructive',
          onPress: async () => {
            await archiveExercise(db, exercise.id);
            reload();
          },
        },
      ],
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        {exercise.name}
      </Text>
      <Text style={styles.muted}>
        {subtitle}
        {exercise.archived ? '  ·  Arquivado' : ''}
      </Text>
      {rank && <Text style={styles.rank}>{rank}</Text>}

      {sessions.length === 0 ? (
        <Text style={styles.muted}>Ainda não fizeste este exercício.</Text>
      ) : (
        <>
          <Text style={styles.section}>Melhores marcas</Text>
          <View style={styles.marks}>
            <Mark
              label="Peso máximo"
              value={marks.heaviest ? `${formatKg(marks.heaviest.weightKg)} kg × ${marks.heaviest.reps}` : '—'}
              date={marks.heaviest?.completedAt}
            />
            <Mark
              label="1RM estimado"
              value={marks.e1rm ? `${formatKg(marks.e1rm.e1rm)} kg` : '—'}
              date={marks.e1rm?.completedAt}
              note={marks.e1rm ? `com ${formatKg(marks.e1rm.weightKg)} kg × ${marks.e1rm.reps}` : 'Só com séries até 12 reps'}
            />
          </View>

          {chart.length > 0 && (
            <>
              <Text style={styles.section}>1RM estimado por sessão</Text>
              <LineChart
                points={chart.map((p) => ({ label: formatShortDay(p.date), value: p.e1rm }))}
                accessibilityLabel={`Gráfico do 1RM estimado, ${chart.length} ${chart.length === 1 ? 'sessão' : 'sessões'}`}
              />
            </>
          )}

          <Text style={styles.section}>Sessões</Text>
          {sessions.map((s) => (
            <SessionCard key={s.workoutId} session={s} />
          ))}
        </>
      )}

      {!exercise.archived && <Button label="Arquivar exercício" variant="danger" onPress={confirmArchive} />}
    </ScrollView>
  );
}

function Mark({ label, value, date, note }: { label: string; value: string; date?: string; note?: string }) {
  return (
    <View style={styles.mark}>
      <Text style={styles.markLabel}>{label}</Text>
      <Text style={[styles.markValue, tabularNums]}>{value}</Text>
      {note && <Text style={styles.markNote}>{note}</Text>}
      {date && <Text style={styles.markNote}>{formatLisbonDate(date)}</Text>}
    </View>
  );
}

function SessionCard({ session }: { session: ExerciseSession }) {
  const working = session.sets.filter((s) => !s.isWarmup);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${session.workoutName}, ${formatLisbonDate(session.startedAt)}`}
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: session.workoutId } })}
      style={styles.session}
    >
      <Text style={styles.sessionTitle}>
        {formatLisbonDate(session.startedAt)} · {session.workoutName}
      </Text>
      <Text style={[styles.sessionSets, tabularNums]}>
        {working.length ? working.map((s) => `${formatKg(s.weightKg)} × ${s.reps}`).join(', ') : 'Só aquecimento'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
  rank: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  section: { color: colors.text, fontSize: 19, fontWeight: '600', marginTop: spacing.sm },
  marks: { flexDirection: 'row', gap: spacing.sm },
  mark: { flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: 2 },
  markLabel: { color: colors.textMuted, fontSize: 13 },
  markValue: { color: colors.text, fontSize: 22, fontWeight: '700' },
  markNote: { color: colors.textMuted, fontSize: 12 },
  session: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.md, gap: 2 },
  sessionTitle: { color: colors.textMuted, fontSize: 13 },
  sessionSets: { color: colors.text, fontSize: 15 },
});
