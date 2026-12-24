import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ActiveExercise } from '@/db/repos/workouts';
import { formatVolume } from '@/domain/format';
import { totalVolume } from '@/domain/volume';
import { currentExercise } from '@/domain/workoutFlow';
import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { Button, IconButton } from '@/ui/controls';
import { ExercisePicker } from '@/ui/ExercisePicker';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { count } from '@/ui/labels';
import { Menu, type MenuItem } from '@/ui/Menu';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { Elapsed, FinishButton } from '@/ui/workout/BarItems';
import { confirmRemoveExercise } from '@/ui/workout/confirmRemoveExercise';
import { useEndWorkout } from '@/ui/workout/useEndWorkout';
import { WorkoutOver } from '@/ui/workout/WorkoutOver';

const doneSets = (e: ActiveExercise) => e.sets.filter((s) => s.completedAt !== null);

/** "O treino todo": every exercise at once, to jump to one, reorder, add, or discard the workout. */
export default function AllExercisesScreen() {
  const store = useActiveWorkoutStore();
  const actions = store.getState();
  const workout = useActiveWorkout((s) => s.workout);
  const chosen = useActiveWorkout((s) => s.chosen);
  const { confirmFinish, confirmDiscard } = useEndWorkout();
  const [loaded, setLoaded] = useState(workout !== null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    // Opened directly (a reload on the web): nothing loaded the workout yet.
    if (!store.getState().workout) store.getState().load().finally(() => setLoaded(true));
  }, [store]);

  if (!workout) return loaded ? <WorkoutOver /> : <View style={styles.loading} />;

  const { id, exercises } = workout;
  const all = exercises.flatMap((e) => e.sets);
  const shown = exercises.find((e) => e.id === chosen?.exerciseId) ?? currentExercise(exercises);

  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/workout/[id]', params: { id } }));

  function menu(exercise: ActiveExercise | undefined): MenuItem[] {
    if (!exercise) return [];
    const index = exercises.indexOf(exercise);
    const items: MenuItem[] = [];
    if (index > 0) items.push({ label: 'Subir', onPress: () => actions.moveExercise(exercise.id, -1) });
    if (index < exercises.length - 1) items.push({ label: 'Descer', onPress: () => actions.moveExercise(exercise.id, 1) });
    items.push({ label: 'Remover do treino', danger: true, onPress: () => confirmRemoveExercise(exercise, actions.removeExercise) });
    return items;
  }
  const menuExercise = exercises.find((e) => e.id === menuFor);

  return (
    <>
      <HalvesScroll
        bar={
          <TopBar
            back
            onBack={back}
            title={workout.name}
            note={<Elapsed startedAt={workout.startedAt} />}
            actions={<FinishButton onPress={confirmFinish} />}
          />
        }
        top={
          <>
            <Text size={40} weight={800} color={colors.ink} style={styles.headline}>
              {`${all.filter((s) => s.completedAt !== null).length} de ${count(all.length, 'série', 'séries')}`}
            </Text>
            <Text color={colors.sageMuted}>{`${formatVolume(totalVolume(all))} kg até agora`}</Text>
          </>
        }
      >
        <View style={styles.list}>
          {exercises.map((exercise) => {
            const current = exercise === shown;
            const muted = current ? colors.activeMuted : colors.textMuted;
            return (
              <View key={exercise.id} style={[styles.row, current && styles.rowCurrent]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ir para ${exercise.exerciseName}`}
                  onPress={() => {
                    actions.choose({ exerciseId: exercise.id });
                    back();
                  }}
                  style={({ pressed }) => [styles.rowText, pressed && styles.pressed]}
                >
                  <Text size={17} weight={700} numberOfLines={2}>
                    {exercise.exerciseName}
                  </Text>
                  <Text size={14} color={muted}>
                    {`${doneSets(exercise).length} de ${count(exercise.sets.length, 'série', 'séries')}`}
                  </Text>
                </Pressable>
                <IconButton label={`Mover ou remover ${exercise.exerciseName}`} icon="more" color={muted} onPress={() => setMenuFor(exercise.id)} />
              </View>
            );
          })}
        </View>
        <Button label="Adicionar exercício" icon="plus" variant="secondary" onPress={() => setPicking(true)} style={styles.add} />
        <View style={styles.space} />
        <Button label="Descartar treino" variant="danger" onPress={confirmDiscard} />
      </HalvesScroll>
      <Menu
        visible={menuExercise !== undefined}
        onClose={() => setMenuFor(null)}
        sections={[{ title: menuExercise?.exerciseName, items: menu(menuExercise) }]}
      />
      <ExercisePicker
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={async (exercise) => {
          setPicking(false);
          await actions.addExercise(exercise.id);
          back();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.sage },
  headline: { marginTop: 6 },
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, backgroundColor: colors.card, paddingRight: 4 },
  rowCurrent: { backgroundColor: colors.active },
  rowText: { flex: 1, minHeight: 64, paddingLeft: 18, paddingVertical: 8, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  add: { marginTop: 12 },
  space: { flexGrow: 1, minHeight: 32 },
});
