import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import type { ActiveExercise } from '@/db/repos/workouts';
import { useActiveWorkoutStore } from '@/state/useActiveWorkout';

import { Button } from '../controls';
import { fontFamily } from '../fonts';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { colors } from '../theme';

/** Writes the exercise's note, saving as it is typed. */
export function NoteSheet({ exercise, onClose }: { exercise: ActiveExercise; onClose: () => void }) {
  const actions = useActiveWorkoutStore().getState();
  const [note, setNote] = useState(exercise.note ?? '');
  return (
    <Sheet visible onClose={onClose} footer={<Button label="Feito" onPress={onClose} style={styles.button} />}>
      <Text size={15} weight={600} color={colors.sage} style={styles.title}>
        {`Nota, ${exercise.exerciseName}`}
      </Text>
      <TextInput
        accessibilityLabel={`Nota, ${exercise.exerciseName}`}
        value={note}
        onChangeText={(text) => {
          setNote(text);
          actions.updateNote(exercise.id, text);
        }}
        placeholder="Por exemplo, a altura do banco"
        placeholderTextColor={colors.textMuted}
        multiline
        autoFocus
        style={styles.input}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingTop: 10, paddingBottom: 6 },
  input: { minHeight: 90, color: colors.text, fontFamily: fontFamily[500], fontSize: 17, textAlignVertical: 'top' },
  button: { marginVertical: 8 },
});
