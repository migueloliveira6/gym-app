import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BODY_BACK, BODY_FRONT, type BodyShape } from './bodyShapes';
import { muscleLabel } from './labels';
import { Text } from './Text';
import { colors } from './theme';

/** The body from the front and from the back, with the muscles an exercise works in red. */
export function MuscleMap({ main, helpers }: { main: string; helpers: string[] }) {
  const says = [`Trabalha: ${muscleLabel(main)}`, helpers.length > 0 && `Ajudam: ${helpers.map(muscleLabel).join(', ')}`];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={says.filter(Boolean).join('. ')} style={styles.row}>
      <Body shapes={BODY_FRONT} viewBox="40 85 650 1270" main={main} helpers={helpers} />
      <Body shapes={BODY_BACK} viewBox="760 85 650 1270" main={main} helpers={helpers} />
      <View style={styles.legend}>
        <Key color={colors.muscle} title="Trabalha" muscles={[main]} />
        {helpers.length > 0 && <Key color={colors.muscleHelper} title="Ajudam" muscles={helpers} />}
      </View>
    </View>
  );
}

function Body({ shapes, viewBox, main, helpers }: { shapes: BodyShape[]; viewBox: string; main: string; helpers: string[] }) {
  const colorOf = ({ muscle }: BodyShape) => {
    if (muscle === null) return colors.line;
    if (muscle === main) return colors.muscle;
    return helpers.includes(muscle) ? colors.muscleHelper : colors.outline;
  };
  return (
    <Svg width={92} height={180} viewBox={viewBox}>
      {shapes.map((shape) => (
        <Path key={shape.muscle ?? 'body'} d={shape.d} fill={colorOf(shape)} />
      ))}
    </Svg>
  );
}

function Key({ color, title, muscles }: { color: string; title: string; muscles: string[] }) {
  return (
    <View>
      <View style={styles.key}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text size={14} color={colors.textMuted}>
          {title}
        </Text>
      </View>
      {muscles.map((muscle) => (
        <Text key={muscle} size={15} weight={600}>
          {muscleLabel(muscle)}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legend: { flex: 1, gap: 10, marginLeft: 8 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
