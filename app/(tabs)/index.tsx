import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listRoutines, type RoutineSummary } from '@/db/repos/routines';
import type { ActiveWorkout } from '@/db/repos/workouts';
import { prepareRestNotifications } from '@/services/restTimer';
import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { SettingsButton } from '@/ui/SettingsButton';
import { colors, spacing, touchTarget } from '@/ui/theme';

const openWorkout = (id: string) => router.push({ pathname: '/workout/[id]', params: { id } });

export default function HomeScreen() {
  const db = useDb();
  const store = useActiveWorkoutStore();
  const active = useActiveWorkout((s) => s.workout);
  const [routines, setRoutines] = useState<RoutineSummary[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      listRoutines(db).then((rows) => current && setRoutines(rows));
      store.getState().load();
      return () => {
        current = false;
      };
    }, [db, store]),
  );

  async function start(routineId?: string) {
    prepareRestNotifications(); // channel + permission prompt the first time; the timer works without it
    try {
      openWorkout(await store.getState().start({ routineId }));
    } catch {
      await store.getState().load(); // e.g. a workout was already active: show "Retomar treino"
    }
  }

  return (
    <Screen title="Início" action={<SettingsButton />}>
      {active ? <ResumeBanner workout={active} /> : <Button label="Treino vazio" onPress={() => start()} />}
      <View style={styles.sectionHeader}>
        <Text style={styles.section}>Rotinas</Text>
        {routines && routines.length > 0 && <NewRoutineButton />}
      </View>
      <FlatList
        data={routines ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={routines ? <NoRoutines /> : undefined}
        renderItem={({ item }) => (
          <RoutineCard routine={item} onStart={active ? undefined : () => start(item.id)} />
        )}
      />
    </Screen>
  );
}

function NewRoutineButton() {
  return <Button label="Nova rotina" variant="secondary" onPress={() => router.push('/routine/new')} />;
}

function NoRoutines() {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.empty}>Ainda não tens rotinas.</Text>
      <Text style={styles.emptyHint}>
        Uma rotina guarda os exercícios, as séries e o descanso de um treino que repetes. Também podes começar um
        treino vazio.
      </Text>
      <NewRoutineButton />
    </View>
  );
}

function ResumeBanner({ workout }: { workout: ActiveWorkout }) {
  return (
    <View style={styles.banner}>
      <View style={styles.cardText}>
        <Text style={styles.bannerLabel}>Treino em curso</Text>
        <Text style={styles.cardTitle}>{workout.name}</Text>
      </View>
      <Button label="Retomar treino" onPress={() => openWorkout(workout.id)} />
    </View>
  );
}

/** Tapping the card starts the routine (when no workout is active); "Editar" opens the editor. */
function RoutineCard({ routine, onStart }: { routine: RoutineSummary; onStart?: () => void }) {
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole={onStart ? 'button' : undefined}
        accessibilityLabel={onStart ? `Iniciar ${routine.name}` : undefined}
        disabled={!onStart}
        onPress={onStart}
        style={styles.cardText}
      >
        <Text style={styles.cardTitle}>{routine.name}</Text>
        <Text style={styles.cardSubtitle} numberOfLines={2}>
          {routine.exerciseNames.length ? routine.exerciseNames.join(', ') : 'Sem exercícios'}
        </Text>
      </Pressable>
      <Button
        label="Editar"
        variant="secondary"
        onPress={() => router.push({ pathname: '/routine/[id]', params: { id: routine.id } })}
        accessibilityLabel={`Editar ${routine.name}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { color: colors.text, fontSize: 20, fontWeight: '600' },
  list: { gap: spacing.sm, paddingBottom: spacing.lg },
  empty: { color: colors.text, textAlign: 'center', fontSize: 16 },
  emptyHint: { color: colors.textMuted, textAlign: 'center' },
  emptyBox: { gap: spacing.sm, marginTop: spacing.lg, alignItems: 'center' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#14301F',
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 14,
    padding: spacing.md,
  },
  bannerLabel: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: spacing.md,
  },
  cardText: { flex: 1, gap: 2, minHeight: touchTarget, justifyContent: 'center' },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  cardSubtitle: { color: colors.textMuted, fontSize: 13 },
});
