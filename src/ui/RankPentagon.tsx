import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polygon, Text as SvgText } from 'react-native-svg';

import type { RankedLift } from '@/domain/rankView';
import { MAX_LEVEL } from '@/domain/ranks';
import { RANKED_KEYS, type RankedKey } from '@/domain/standards';

import { fontFamily } from './fonts';
import { colors } from './theme';

const WIDTH = 350;
const HEIGHT = 236;
const CENTER = { x: 175, y: 128 };
const RADIUS = 104;

/** Where each lift's name goes, clockwise from the top like the corners. */
const NAMES: Record<RankedKey, { x: number; y: number; anchor: 'start' | 'middle' | 'end'; text: string }> = {
  bench: { x: 175, y: 14, anchor: 'middle', text: 'Supino' },
  squat: { x: 286, y: 92, anchor: 'start', text: 'Agach.' },
  deadlift: { x: 246, y: 230, anchor: 'start', text: 'Peso morto' },
  ohp: { x: 104, y: 230, anchor: 'end', text: 'Press militar' },
  row: { x: 64, y: 92, anchor: 'end', text: 'Remada' },
};

/** The corner for a lift at a score: 0 is the centre, the top level the edge. */
function corner(index: number, score: number) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / RANKED_KEYS.length;
  const distance = (RADIUS * score) / MAX_LEVEL;
  return { x: CENTER.x + Math.cos(angle) * distance, y: CENTER.y + Math.sin(angle) * distance };
}

const outline = (scores: number[]) => scores.map((s, i) => corner(i, s)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/** The five lifts at a glance: the further out, the higher the level. One ring per level. */
export function RankPentagon({ lifts }: { lifts: RankedLift[] }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={lifts.map((l) => `${l.name}: ${l.level.name}`).join(', ')}
      style={styles.box}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {Array.from({ length: MAX_LEVEL }, (_, i) => (
          <Polygon key={i} points={outline(lifts.map(() => i + 1))} fill="none" stroke={colors.sageLine} strokeWidth={1.4} />
        ))}
        <Polygon points={outline(lifts.map((l) => l.score))} fill={colors.active} stroke={colors.ink} strokeWidth={2.5} strokeLinejoin="round" />
        {lifts.map((lift, i) => {
          const { x, y } = corner(i, lift.score);
          const name = NAMES[lift.key];
          return [
            lift.score > 0 && <Circle key={lift.key} cx={x} cy={y} r={4.5} fill={colors.ink} />,
            <SvgText key={`${lift.key}-name`} x={name.x} y={name.y} textAnchor={name.anchor} fontSize={14} fontFamily={fontFamily[600]} fill={colors.ink}>
              {name.text}
            </SvgText>,
          ];
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ box: { width: '100%', aspectRatio: WIDTH / HEIGHT, marginTop: 10 } });
