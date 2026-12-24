import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from './theme';

const BOX = 256;
const RADIUS = 112;
const LENGTH = 2 * Math.PI * RADIUS;

/** A ring that empties from full (`part` 1) to nothing (0), with `children` in the middle. */
export function RestRing({ part, size, children }: { part: number; size: number; children: ReactNode }) {
  const circle = { cx: BOX / 2, cy: BOX / 2, r: RADIUS, fill: 'none', strokeWidth: 18 };
  return (
    <View style={{ width: size, height: size }}>
      <View aria-hidden>
        <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
          <Circle {...circle} stroke={colors.sageTrack} />
          <Circle
            {...circle}
            stroke={colors.ink}
            strokeLinecap="round"
            strokeDasharray={[LENGTH * Math.min(1, Math.max(0, part)), LENGTH]}
            transform={`rotate(-90 ${BOX / 2} ${BOX / 2})`}
          />
        </Svg>
      </View>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
});
