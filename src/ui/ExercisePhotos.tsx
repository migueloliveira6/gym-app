import { Image, StyleSheet, View } from 'react-native';

import { EXERCISE_PHOTOS } from './photoFiles';
import { Icon } from './Icon';
import { Text } from './Text';
import { colors } from './theme';

/** Each file has the two photos side by side, 3:2 each: start on the left, end on the right. */
const RATIO = 3 / 2;
const THUMB = 48;

/** How the exercise starts and how it ends. Nothing for the exercises without photos (24, and the person's own). */
export function ExercisePhotos({ id }: { id: string }) {
  if (!EXERCISE_PHOTOS[id]) return null;
  return (
    <View style={styles.pair}>
      <Photo id={id} end={false} />
      <Photo id={id} end />
    </View>
  );
}

function Photo({ id, end }: { id: string; end: boolean }) {
  const label = end ? 'Fim' : 'Início';
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label} do movimento`} style={styles.photo}>
      <View style={styles.frame}>
        <Image source={EXERCISE_PHOTOS[id]()} resizeMode="cover" fadeDuration={0} style={[styles.both, end && styles.showEnd]} />
      </View>
      <Text size={14} color={colors.textMuted}>
        {label}
      </Text>
    </View>
  );
}

/** The start of the movement in small, for the lists. The name next to it says what it is. */
export function ExerciseThumb({ id }: { id: string }) {
  const photo = EXERCISE_PHOTOS[id];
  return (
    <View aria-hidden testID="exercise-thumb" style={styles.thumb}>
      {photo ? (
        <Image testID="exercise-thumb-photo" source={photo()} resizeMode="cover" fadeDuration={0} style={styles.thumbPhoto} />
      ) : (
        <Icon name="dumbbell" size={22} color={colors.disabled} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 8 },
  photo: { flex: 1, gap: 4 },
  frame: { aspectRatio: RATIO, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.card },
  both: { position: 'absolute', top: 0, left: 0, width: '200%', height: '100%' },
  showEnd: { left: '-100%' },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  // The middle of the first photo.
  thumbPhoto: { position: 'absolute', top: 0, left: -(THUMB * RATIO - THUMB) / 2, width: 2 * THUMB * RATIO, height: THUMB },
});
