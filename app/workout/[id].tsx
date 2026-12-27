import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ActiveExercise, ActiveSet } from '@/db/repos/workouts';
import { formatDuration } from '@/domain/format';
import { currentExercise, lastCompleted, nextSet, pendingSet, setTitle } from '@/domain/workoutFlow';
import { useActiveWorkout, useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { IconButton } from '@/ui/controls';
import { ExercisePicker } from '@/ui/ExercisePicker';
import { Halves, TopBar } from '@/ui/Halves';
import { Menu, type MenuSection } from '@/ui/Menu';
import { Text } from '@/ui/Text';
import { colors, touchTarget } from '@/ui/theme';
import { useKeyboardOpen } from '@/ui/useKeyboardOpen';
import { useRestLeft } from '@/ui/useRestLeft';
import { Elapsed, FinishButton } from '@/ui/workout/BarItems';
import { confirmRemoveExercise } from '@/ui/workout/confirmRemoveExercise';
import { HowToSheet } from '@/ui/workout/HowToSheet';
import { NoteSheet } from '@/ui/workout/NoteSheet';
import { NothingLeft } from '@/ui/workout/NothingLeft';
import { RestControls, RestCountdown } from '@/ui/workout/Rest';
import { SetList } from '@/ui/workout/SetList';
import { SetPad } from '@/ui/workout/SetPad';
import { useEndWorkout } from '@/ui/workout/useEndWorkout';
import { WorkoutOver } from '@/ui/workout/WorkoutOver';

/** Keeps the screen from sleeping while it is mounted (only while an active workout is shown). */
function KeepScreenOn() {
  // On the web the wake lock may be unavailable; then the screen just follows the browser.
  useKeepAwake('active-workout', { suppressDeactivateWarnings: true });
  return null;
}

/**
 * The active workout, one exercise at a time. It follows the sets done (see domain/workoutFlow)
 * unless the person went to look at something else (`chosen`); ✓ goes back to following.
 */
export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useActiveWorkoutStore();
  const actions = store.getState();
  const workout = useActiveWorkout((s) => s.workout);
  const previous = useActiveWorkout((s) => s.previous);
  const coached = useActiveWorkout((s) => s.coached);
  const chosen = useActiveWorkout((s) => s.chosen);
  const restEndsAt = useActiveWorkout((s) => s.restEndsAt);
  const restLeft = useRestLeft(restEndsAt);
  const typing = useKeyboardOpen();
  const { confirmFinish } = useEndWorkout();
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<'menu' | 'howTo' | 'note' | 'picker' | null>(null);
  const close = () => setOpen(null);

  useEffect(() => {
    store
      .getState()
      .load()
      .finally(() => setLoaded(true));
  }, [store, id]);

  if (!loaded) return <View style={styles.loading} />;
  if (!workout || workout.id !== id) return <WorkoutOver />;

  const { exercises } = workout;
  const next = nextSet(exercises);
  const last = lastCompleted(exercises);
  const chosenExercise = exercises.find((e) => e.id === chosen?.exerciseId);
  const exercise = chosenExercise ?? currentExercise(exercises);
  const set = exercise && (exercise.sets.find((s) => s.id === chosen?.setId) ?? pendingSet(exercise));
  const index = exercise ? exercises.indexOf(exercise) : -1;
  const resting = restLeft !== null && !chosenExercise;

  const goTo = (e: ActiveExercise | undefined) => (e ? () => actions.choose({ exerciseId: e.id }) : undefined);

  async function addSet(e: ActiveExercise) {
    await actions.addSet(e.id);
    if (store.getState().chosen) actions.choose({ exerciseId: e.id }); // no longer on a set being corrected
  }

  return (
    <>
      <KeepScreenOn />
      <Halves
        bar={
          <TopBar
            back
            title={workout.name}
            note={
              restLeft !== null && chosenExercise ? (
                <RestReminder left={restLeft} onPress={() => actions.choose(null)} />
              ) : (
                <Elapsed startedAt={workout.startedAt} />
              )
            }
            actions={
              <>
                <IconButton label="Ver o treino todo" icon="list" color={colors.ink} onPress={() => router.push('/workout/all')} />
                {(next || set) && <FinishButton onPress={confirmFinish} />}
              </>
            }
          />
        }
        top={
          !typing && (
            <>
              <Progress exercises={exercises} />
              {resting && restEndsAt !== null ? (
                <RestCountdown endsAt={restEndsAt} left={restLeft} planned={last?.exercise.restSeconds ?? null} />
              ) : exercise ? (
                <>
                  <View style={styles.name}>
                    <Text size={exercise.exerciseName.length > 24 ? 28 : 33} weight={800} color={colors.ink} accessibilityRole="header" numberOfLines={3} style={styles.nameText}>
                      {exercise.exerciseName}
                    </Text>
                    <View style={styles.more}>
                      <IconButton label="Opções do exercício" icon="more" color={colors.ink} onPress={() => setOpen('menu')} />
                    </View>
                  </View>
                  {exercise.note && (
                    <Text size={15} color={colors.sageMuted} numberOfLines={2}>
                      {exercise.note}
                    </Text>
                  )}
                  <SetList
                    exercise={exercise}
                    previous={previous[exercise.exerciseId] ?? []}
                    selectedId={set?.id}
                    onSelect={(setId) => actions.choose({ exerciseId: exercise.id, setId })}
                  />
                </>
              ) : (
                <Text size={33} weight={800} color={colors.ink}>
                  Adiciona o primeiro exercício
                </Text>
              )}
            </>
          )
        }
      >
        {resting && next ? (
          <RestControls
            next={next}
            last={last}
            previous={previous[next.exercise.exerciseId] ?? []}
            onCorrect={() => last && actions.choose({ exerciseId: last.exercise.id, setId: last.set.id })}
          />
        ) : exercise && set ? (
          <SetPad
            key={`${set.id}-${set.isWarmup}`}
            exercise={exercise}
            set={set}
            previous={previous[exercise.exerciseId] ?? []}
            coached={coached.includes(exercise.exerciseId)}
            onPrevious={goTo(exercises[index - 1])}
            onNext={goTo(exercises[index + 1])}
            onContinue={() => actions.choose(null)}
          />
        ) : (
          <NothingLeft
            title={exercise ? (next ? 'Exercício feito' : 'Sem séries por fazer') : undefined}
            onAddSet={exercise ? () => addSet(exercise) : undefined}
            continueIn={next?.exercise.exerciseName}
            onContinue={() => actions.choose(null)}
            onAddExercise={() => setOpen('picker')}
            onFinish={confirmFinish}
            onSkipRest={restLeft !== null ? actions.skipRest : undefined}
          />
        )}
      </Halves>

      {exercise && (
        <Menu
          visible={open === 'menu'}
          onClose={close}
          sections={exerciseMenu(exercise, set, {
            toggleWarmup: (s) => actions.updateSet(s.id, { isWarmup: !s.isWarmup }),
            removeSet: (s) => actions.removeSet(s.id),
            addSet: () => addSet(exercise),
            howTo: () => setOpen('howTo'),
            note: () => setOpen('note'),
            history: () => router.push({ pathname: '/exercise/[id]', params: { id: exercise.exerciseId } }),
            remove: () => confirmRemoveExercise(exercise, actions.removeExercise),
          })}
        />
      )}
      {exercise && open === 'howTo' && <HowToSheet exercise={exercise} onClose={close} />}
      {exercise && open === 'note' && <NoteSheet exercise={exercise} onClose={close} />}
      <ExercisePicker
        visible={open === 'picker'}
        onClose={close}
        onPick={(picked) => {
          close();
          actions.addExercise(picked.id);
        }}
      />
    </>
  );
}

function exerciseMenu(
  exercise: ActiveExercise,
  set: ActiveSet | null,
  run: {
    toggleWarmup: (set: ActiveSet) => void;
    removeSet: (set: ActiveSet) => void;
    addSet: () => void;
    howTo: () => void;
    note: () => void;
    history: () => void;
    remove: () => void;
  },
): MenuSection[] {
  const sections: MenuSection[] = [
    {
      title: exercise.exerciseName,
      items: [
        { label: 'Adicionar série', hint: exercise.sets.length ? 'igual à última' : undefined, onPress: run.addSet },
        { label: 'Como se faz', onPress: run.howTo },
        { label: exercise.note ? 'Mudar a nota' : 'Escrever nota', onPress: run.note },
        { label: 'Ver histórico e recordes', onPress: run.history },
        { label: 'Remover do treino', danger: true, onPress: run.remove },
      ],
    },
  ];
  if (set) {
    sections.unshift({
      title: setTitle(exercise, set.id),
      items: [
        { label: set.isWarmup ? 'Passar a série normal' : 'Passar a aquecimento', onPress: () => run.toggleWarmup(set) },
        { label: 'Remover série', onPress: () => run.removeSet(set) },
      ],
    });
  }
  return sections;
}

/** The rest in small, while looking at another exercise; tapping goes back to it. */
function RestReminder({ left, onPress }: { left: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Ver o descanso" onPress={onPress} style={styles.reminder}>
      <View style={styles.reminderPill}>
        <Text size={15} weight={700} tabular>
          {formatDuration(left)}
        </Text>
      </View>
    </Pressable>
  );
}

/** One segment per exercise, filled as its sets get done. */
function Progress({ exercises }: { exercises: ActiveExercise[] }) {
  return (
    <View aria-hidden style={styles.progress}>
      {exercises.map((e) => {
        const done = e.sets.filter((s) => s.completedAt !== null).length;
        return (
          <View key={e.id} style={styles.track}>
            <View style={[styles.fill, { width: `${(100 * done) / Math.max(1, e.sets.length)}%` }]} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.sage },
  name: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nameText: { flex: 1 },
  more: { marginTop: -6, marginRight: -12 },
  reminder: { minHeight: touchTarget, justifyContent: 'center' },
  reminderPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 16, backgroundColor: colors.ink },
  progress: { flexDirection: 'row', gap: 5, marginTop: 6, marginBottom: 20 },
  track: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.sageTrack, overflow: 'hidden' },
  fill: { height: 5, backgroundColor: colors.ink },
});
