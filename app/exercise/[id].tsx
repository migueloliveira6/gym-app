import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Db } from '@/db/Db';
import { useDb } from '@/db/DbContext';
import { archiveExercise, getExercise } from '@/db/repos/exercises';
import { bestE1rmBySession, exerciseHistory, exerciseSessions, type ExerciseSession } from '@/db/repos/history';
import { formatLisbonDate, formatShortDay } from '@/domain/dates';
import { exerciseInfo } from '@/domain/exerciseInfo';
import { formatKg } from '@/domain/format';
import { exerciseRank } from '@/domain/rankView';
import { bestMarks } from '@/domain/records';
import { showAlert } from '@/ui/alert';
import { IconButton } from '@/ui/controls';
import { ExercisePhotos } from '@/ui/ExercisePhotos';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { Icon } from '@/ui/Icon';
import { count, equipmentLabel, muscleLabel } from '@/ui/labels';
import { LineChart } from '@/ui/LineChart';
import { Menu } from '@/ui/Menu';
import { MuscleMap } from '@/ui/MuscleMap';
import { RankCard } from '@/ui/Rank';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

/** Which weight counts, for the equipment that comes in pairs. */
const ONE_OF_TWO: Record<string, string> = {
  dumbbell: 'Com halteres, conta o peso de um só.',
  kettlebells: 'Com kettlebells, conta o peso de uma só.',
};

async function loadExercise(db: Db, id: string) {
  const exercise = await getExercise(db, id);
  if (!exercise) return 'missing' as const;
  const [sets, chart, sessions, rank] = await Promise.all([
    exerciseHistory(db, id),
    bestE1rmBySession(db, id),
    exerciseSessions(db, id),
    exerciseRank(db, exercise),
  ]);
  return { exercise, marks: bestMarks(sets), chart, sessions, rank };
}

/** One exercise: how it is done, e1RM over time, its rank, best marks with their dates, and past sessions. */
export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const [archived, setArchived] = useState(false);
  const [menu, setMenu] = useState(false);
  const data = useFocusData(useCallback(() => loadExercise(db, id), [db, id]));

  if (data === null || data === 'missing') {
    return (
      <HalvesScroll
        bar={<TopBar back title="Exercício" />}
        top={
          <Text size={28} weight={800} color={colors.ink}>
            {data ? 'Este exercício não existe.' : ' '}
          </Text>
        }
      >
        {null}
      </HalvesScroll>
    );
  }

  const { exercise, marks, chart, sessions, rank } = data;
  const isArchived = archived || exercise.archived;
  const kind = [muscleLabel(exercise.muscleGroup), exercise.equipment && equipmentLabel(exercise.equipment)].filter(Boolean).join(', ');
  const subtitle = [kind, isArchived && 'Arquivado'].filter(Boolean).join('. ');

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
            setArchived(true);
          },
        },
      ],
    );
  }

  return (
    <>
      <HalvesScroll
        bar={
          <TopBar
            back
            title="Exercício"
            actions={!isArchived && <IconButton label="Mais opções" icon="more" color={colors.ink} onPress={() => setMenu(true)} />}
          />
        }
        top={
          <>
            <Text size={28} weight={800} color={colors.ink} accessibilityRole="header">
              {exercise.name}
            </Text>
            <Text color={colors.sageMuted} style={styles.subtitle}>
              {subtitle}
            </Text>
            {chart.length > 0 && (
              <LineChart
                points={chart.map((p) => ({ label: formatShortDay(p.date), value: p.e1rm }))}
                accessibilityLabel={`Gráfico do 1RM estimado, ${count(chart.length, 'sessão', 'sessões')}`}
              />
            )}
          </>
        }
      >
        <View style={styles.blocks}>
          <ExercisePhotos id={exercise.id} />
          {rank && (
            <RankCard result={rank} lift={exercise.rankedKey !== null} oneOfTwo={ONE_OF_TWO[exercise.equipment ?? ''] ?? null} />
          )}
          {sessions.length > 0 && (
            <View style={styles.marks}>
              <Mark
                label="Peso máximo"
                value={marks.heaviest && `${formatKg(marks.heaviest.weightKg)} kg × ${marks.heaviest.reps}`}
                date={marks.heaviest?.completedAt}
              />
              <Mark
                label="1RM estimado"
                value={marks.e1rm && `${formatKg(marks.e1rm.e1rm)} kg`}
                note={marks.e1rm ? `com ${formatKg(marks.e1rm.weightKg)} kg × ${marks.e1rm.reps}` : 'Só com séries até 12 reps'}
                date={marks.e1rm?.completedAt}
              />
            </View>
          )}
          <MuscleMap main={exercise.muscleGroup} helpers={exerciseInfo(exercise.id)?.secondaryMuscles ?? []} />
        </View>
        <Text size={20} weight={700} accessibilityRole="header" style={styles.section}>
          Sessões
        </Text>
        {sessions.length === 0 && <Text color={colors.textMuted}>Ainda não fizeste este exercício.</Text>}
        {sessions.map((s) => (
          <SessionRow key={s.workoutId} session={s} />
        ))}
      </HalvesScroll>
      <Menu
        visible={menu}
        onClose={() => setMenu(false)}
        sections={[{ title: exercise.name, items: [{ label: 'Arquivar exercício', danger: true, onPress: confirmArchive }] }]}
      />
    </>
  );
}

function Mark({ label, value, date, note }: { label: string; value: string | null; date?: string; note?: string }) {
  return (
    <View style={styles.mark}>
      <Text size={14} color={colors.textMuted}>
        {label}
      </Text>
      <Text size={24} weight={800} tabular>
        {value ?? '—'}
      </Text>
      {note && (
        <Text size={14} color={colors.textMuted}>
          {note}
        </Text>
      )}
      {date && (
        <Text size={14} color={colors.textMuted}>
          {formatLisbonDate(date)}
        </Text>
      )}
    </View>
  );
}

function SessionRow({ session }: { session: ExerciseSession }) {
  const working = session.sets.filter((s) => !s.isWarmup);
  const title = `${formatLisbonDate(session.startedAt)}, ${session.workoutName}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: session.workoutId } })}
      style={({ pressed }) => [styles.session, pressed && styles.pressed]}
    >
      <View style={styles.sessionText}>
        <Text weight={700} numberOfLines={1}>
          {title}
        </Text>
        <Text size={14} color={colors.textMuted} tabular>
          {working.length ? working.map((s) => `${formatKg(s.weightKg)} × ${s.reps}`).join(', ') : 'Só aquecimento'}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  subtitle: { marginTop: 4 },
  blocks: { gap: 16 },
  marks: { flexDirection: 'row', gap: 8 },
  mark: { flex: 1, borderRadius: 20, backgroundColor: colors.card, paddingVertical: 14, paddingHorizontal: 16 },
  section: { marginTop: 20, marginBottom: 8 },
  session: { minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.line },
  sessionText: { flex: 1 },
  pressed: { opacity: 0.6 },
});
