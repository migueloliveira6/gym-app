import { router } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Db } from '@/db/Db';
import { useDb } from '@/db/DbContext';
import { latestCoachPlan } from '@/db/repos/coachPlans';
import { lastDoneByRoutine, listWorkouts, trainingDays } from '@/db/repos/history';
import { listRoutines, type RoutineSummary } from '@/db/repos/routines';
import { weekSuggestions } from '@/domain/coach/coach';
import { toLisbonDate } from '@/domain/dates';
import { daysAgoLabel, daysBetween, gridStart, weekGrid } from '@/domain/trainingDays';
import { prepareRestNotifications } from '@/services/restTimer';
import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { Button, IconButton, TextButton } from '@/ui/controls';
import { DotField } from '@/ui/DotField';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { Icon } from '@/ui/Icon';
import { count } from '@/ui/labels';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

type Routine = RoutineSummary & { /** Lisbon day it was last done. */ lastDone: string | null };

/** The routines of the coach's plan, and how many things it suggests this week; null without a plan. */
async function loadCoach(db: Db, now: string) {
  const plan = await latestCoachPlan(db);
  return plan && { routineIds: plan.training.routineIds, suggestions: (await weekSuggestions(db, plan, now)).length };
}

async function loadHome(db: Db) {
  const now = new Date().toISOString();
  const today = toLisbonDate(now);
  const [days, latest, routines, lastDone, coach] = await Promise.all([
    trainingDays(db, gridStart(today)),
    listWorkouts(db, { limit: 1 }),
    listRoutines(db),
    lastDoneByRoutine(db),
    loadCoach(db, now),
  ]);
  const withDate = routines.map((r): Routine => ({ ...r, lastDone: lastDone[r.id] ? toLisbonDate(lastDone[r.id]) : null }));
  // Longest without training first. The ones never done go last, but a new day of the coach's plan goes first.
  // Ties stay in alphabetical order.
  const order = (r: Routine) => r.lastDone ?? (coach?.routineIds.includes(r.id) ? '0' : '9');
  withDate.sort((a, b) => order(a).localeCompare(order(b)));
  return { today, days, firstUse: latest.length === 0, routines: withDate, suggestions: coach?.suggestions ?? null };
}

export default function HomeScreen() {
  const db = useDb();
  const store = useActiveWorkoutStore();
  const active = useActiveWorkout((s) => s.workout);
  const data = useFocusData(useCallback(() => loadHome(db), [db]));

  async function start(routineId?: string) {
    prepareRestNotifications(); // channel + permission prompt the first time; the timer works without it
    try {
      const id = await store.getState().start({ routineId });
      router.push({ pathname: '/workout/[id]', params: { id } });
    } catch {
      await store.getState().load(); // e.g. a workout was already active: show "Retomar treino"
    }
  }

  return (
    <HalvesScroll
      tab
      bar={
        <TopBar
          title="Início"
          actions={<IconButton label="Definições" icon="gear" color={colors.ink} onPress={() => router.push('/settings')} />}
        />
      }
      top={
        data && (
          <>
            <Text size={40} weight={800} color={colors.ink} style={styles.headline}>
              {data.firstUse ? 'Hoje é o primeiro dia' : `${count(data.days.length, 'treino', 'treinos', 'Nenhum')} em 12\u00a0semanas`}
            </Text>
            <DotField weeks={weekGrid(data.today, data.days)} />
          </>
        )
      }
    >
      {data?.routines.length === 0 && <FirstRoutine onStart={active ? undefined : () => start()} />}
      {data !== null && data.routines.length > 0 && (
        <>
          <View style={styles.header}>
            <Text size={20} weight={700} accessibilityRole="header" style={styles.title}>
              Treinar
            </Text>
            {!active && <TextButton label="Treino vazio" onPress={() => start()} />}
            <TextButton label="Rotina" accessibilityLabel="Nova rotina" icon="plus" onPress={newRoutine} />
          </View>
          <View style={styles.list}>
            {data.routines.map((routine, i) => (
              <RoutineRow
                key={routine.id}
                routine={routine}
                today={data.today}
                next={i === 0 && !active}
                onStart={active ? undefined : () => start(routine.id)}
              />
            ))}
          </View>
        </>
      )}
      {data && <CoachRow suggestions={data.suggestions} />}
    </HalvesScroll>
  );
}

const newRoutine = () => router.push('/routine/new');

function FirstRoutine({ onStart }: { onStart?: () => void }) {
  return (
    <>
      <Text size={20} weight={700} accessibilityRole="header">
        Cria a tua primeira rotina
      </Text>
      <Text color={colors.textMuted} style={styles.explain}>
        Guarda os exercícios, as séries e o descanso de um treino que repetes. Depois é só tocar para começar.
      </Text>
      <View style={styles.buttons}>
        <Button label="Nova rotina" icon="plus" onPress={newRoutine} style={styles.button} />
        {onStart && <Button label="Treino vazio" variant="secondary" onPress={onStart} style={styles.button} />}
      </View>
    </>
  );
}

/** Tapping the row starts the routine (when no workout is active); ⋯ opens the editor. */
function RoutineRow({ routine, today, next, onStart }: { routine: Routine; today: string; next: boolean; onStart?: () => void }) {
  const done = routine.lastDone ? daysAgoLabel(daysBetween(routine.lastDone, today)) : 'Ainda não feita';
  const muted = next ? colors.activeMuted : colors.textMuted;
  return (
    <View style={[styles.row, next && styles.rowNext]}>
      <Pressable
        accessibilityRole={onStart ? 'button' : undefined}
        accessibilityLabel={onStart ? `Iniciar ${routine.name}` : undefined}
        disabled={!onStart}
        onPress={onStart}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
      >
        {onStart && <Icon name="play" color={colors.sage} />}
        <View style={styles.rowText}>
          <Text size={18} weight={700} numberOfLines={1}>
            {routine.name}
          </Text>
          <Text size={14} color={muted} numberOfLines={1}>
            {`${done}, ${count(routine.exerciseNames.length, 'exercício', 'exercícios')}`}
          </Text>
        </View>
      </Pressable>
      <IconButton
        label={`Editar ${routine.name}`}
        icon="more"
        color={muted}
        onPress={() => router.push({ pathname: '/routine/[id]', params: { id: routine.id } })}
      />
    </View>
  );
}

function CoachRow({ suggestions }: { suggestions: number | null }) {
  const text =
    suggestions === null
      ? 'Um plano de treino e de nutrição para ti'
      : suggestions > 0
        ? `${count(suggestions, 'sugestão', 'sugestões')} para esta semana`
        : 'Nada a mudar esta semana';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Treinador, ${text}`}
      onPress={() => router.push(suggestions ? '/coach/current?tab=week' : '/coach/current')}
      style={({ pressed }) => [styles.coach, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text size={18} weight={700}>
          Treinador
        </Text>
        <Text size={14} weight={suggestions ? 700 : 500} color={suggestions ? colors.sage : colors.textMuted}>
          {text}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headline: { marginTop: 6, marginBottom: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -10, marginBottom: 6 },
  title: { flex: 1 },
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, backgroundColor: colors.card, paddingRight: 6 },
  rowNext: { backgroundColor: colors.active },
  rowMain: { flex: 1, minHeight: 66, paddingLeft: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowText: { flex: 1 },
  coach: { minHeight: 66, marginTop: 20, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, borderWidth: 1.5, borderColor: colors.outline },
  pressed: { opacity: 0.6 },
  explain: { marginTop: 6 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 },
  button: { flexGrow: 1 },
});
