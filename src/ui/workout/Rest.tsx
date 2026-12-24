import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import type { ActiveExercise, ActiveSet } from '@/db/repos/workouts';
import { formatDuration, formatKg } from '@/domain/format';
import { setTitle, shownValues, workingNumber } from '@/domain/workoutFlow';
import { getDefaultRestSeconds } from '@/services/restTimer';
import { useActiveWorkoutStore } from '@/state/useActiveWorkout';

import { RestRing } from '../RestRing';
import { Text } from '../Text';
import { colors } from '../theme';
import { useWorkoutSizes } from './layout';

type SetOf = { exercise: ActiveExercise; set: ActiveSet };
const DOUBLE_TAP_MS = 600;

/** The top half while resting: the time left, out of the rest planned for the exercise just done. */
export function RestCountdown({ endsAt, left, planned }: { endsAt: number; left: number; planned: number | null }) {
  const db = useDb();
  const { ring } = useWorkoutSizes();
  const [byDefault, setByDefault] = useState(0);
  useEffect(() => {
    getDefaultRestSeconds(db).then(setByDefault);
  }, [db]);
  // +15 can make it longer than planned: then it counts from what was left at that moment.
  const [from, setFrom] = useState({ endsAt, left });
  if (from.endsAt !== endsAt) setFrom({ endsAt, left });
  const total = Math.max(planned ?? byDefault, from.left);

  return (
    <View style={styles.top}>
      <RestRing part={left / total} size={ring}>
        <Text size={ring * 0.3} weight={800} color={colors.ink} tabular accessibilityLabel={`Descanso: ${formatDuration(left)}`}>
          {formatDuration(left)}
        </Text>
        <Text color={colors.sageMuted} tabular>
          {`de ${formatDuration(total)}`}
        </Text>
      </RestRing>
    </View>
  );
}

/** The bottom half while resting: what comes next, what was just done, and the rest's own buttons. */
export function RestControls({ next, last, previous, onCorrect }: { next: SetOf; last: SetOf | null; previous: { weightKg: number; reps: number }[]; onCorrect: () => void }) {
  const actions = useActiveWorkoutStore().getState();
  const sizes = useWorkoutSizes();
  const { number, total } = workingNumber(next.exercise, next.set.id);
  const { weightKg, reps } = shownValues(next.exercise, next.set, previous);
  const title = setTitle(next.exercise, next.set.id).toLowerCase();

  function skip() {
    // "Saltar" takes the place of ✓: the second tap of a double tap must not lose the rest.
    if (last && Date.now() - Date.parse(last.set.completedAt!) < DOUBLE_TAP_MS) return;
    actions.skipRest();
  }

  return (
    <View style={{ minHeight: sizes.panel }}>
      <Text size={15} color={colors.textMuted}>
        {`A seguir, ${title}${number ? ` de ${total}` : ''}`}
      </Text>
      {weightKg !== null && reps !== null && (
        <Text size={34} weight={800} tabular>
          {`${formatKg(weightKg)} kg × ${reps}`}
        </Text>
      )}
      <Text size={15} color={colors.textMuted} numberOfLines={1}>
        {next.exercise.exerciseName}
      </Text>
      {last && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Corrigir ${setTitle(last.exercise, last.set.id).toLowerCase()}, ${last.exercise.exerciseName}`}
          onPress={onCorrect}
          style={({ pressed }) => [styles.last, pressed && styles.pressed]}
        >
          <Text size={15} color={colors.textMuted}>
            Acabaste de fazer
          </Text>
          <Text size={17} weight={700} tabular>
            {`${formatKg(last.set.weightKg)} kg × ${last.set.reps}`}
          </Text>
        </Pressable>
      )}
      <View style={styles.buttons}>
        <Adjust label="Menos 15 segundos de descanso" text="−15" onPress={() => actions.adjustRest(-15)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Saltar descanso"
          onPress={skip}
          style={({ pressed }) => [
            styles.skip,
            { width: sizes.check, height: sizes.check, borderRadius: sizes.check / 2 },
            pressed && styles.pressed,
          ]}
        >
          <Text size={17} weight={700} color={colors.sage}>
            Saltar
          </Text>
        </Pressable>
        <Adjust label="Mais 15 segundos de descanso" text="+15" onPress={() => actions.adjustRest(15)} />
      </View>
    </View>
  );
}

function Adjust({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.adjust, pressed && styles.pressed]}>
      <Text size={17} weight={700} tabular>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  last: {
    minHeight: 54,
    marginTop: 14,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.card,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    justifyContent: 'space-between',
  },
  buttons: { flex: 1, minHeight: 100, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adjust: { width: 72, height: 52, borderRadius: 26, backgroundColor: colors.active, alignItems: 'center', justifyContent: 'center' },
  skip: { borderWidth: 3, borderColor: colors.sage, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
