import { StyleSheet, View } from 'react-native';

import type { ActiveExercise } from '@/db/repos/workouts';
import { exerciseInfo } from '@/domain/exerciseInfo';

import { Button } from '../controls';
import { ExercisePhotos } from '../ExercisePhotos';
import { MuscleMap } from '../MuscleMap';
import { Sheet } from '../Sheet';
import { Text } from '../Text';

/** How the exercise in view is done, without leaving the workout. */
export function HowToSheet({ exercise, onClose }: { exercise: ActiveExercise; onClose: () => void }) {
  return (
    <Sheet visible onClose={onClose} footer={<Button label="Fechar" variant="secondary" onPress={onClose} />}>
      <View style={styles.content}>
        <Text size={20} weight={700} accessibilityRole="header">
          {exercise.exerciseName}
        </Text>
        <ExercisePhotos id={exercise.exerciseId} />
        <MuscleMap main={exercise.muscleGroup} helpers={exerciseInfo(exercise.exerciseId)?.secondaryMuscles ?? []} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingVertical: 10 } });
