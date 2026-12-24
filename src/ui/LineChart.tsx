import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline, Text as SvgText } from 'react-native-svg';

import { formatKg } from '@/domain/format';

import { fontFamily } from './fonts';
import { colors } from './theme';

const HEIGHT = 154;
const TOP = 34; // room for the best value, written above its dot
const BOTTOM = 32;
const SIDE = 10;
const MAX_DOTS = 24; // more than this and the dots would touch

/** A line on the sage half, with the best value marked, and the first and last label below. */
export function LineChart({ points, accessibilityLabel }: { points: { label: string; value: number }[]; accessibilityLabel: string }) {
  const [width, setWidth] = useState(0);
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const best = values.indexOf(max); // the first time, like the best marks

  const x = (i: number) => (points.length === 1 ? width / 2 : SIDE + (i * (width - 2 * SIDE)) / (points.length - 1));
  const y = (v: number) => (max === min ? TOP + 20 : TOP + ((max - v) / (max - min)) * (HEIGHT - TOP - BOTTOM));
  const anchor = (at: number) => (at < 30 ? 'start' : at > width - 30 ? 'end' : 'middle');

  return (
    <View
      style={styles.box}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {width > 0 && points.length > 0 && (
        <Svg width={width} height={HEIGHT}>
          <Polyline
            points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}
            fill="none"
            stroke={colors.ink}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {points.length <= MAX_DOTS && points.map((p, i) => <Circle key={i} cx={x(i)} cy={y(p.value)} r={4.5} fill={colors.ink} />)}
          <Circle cx={x(best)} cy={y(max)} r={7} fill={colors.active} />
          <SvgText
            x={anchor(x(best)) === 'middle' ? x(best) : anchor(x(best)) === 'start' ? 0 : width}
            y={y(max) - 14}
            fill={colors.ink}
            fontFamily={fontFamily[800]}
            fontSize={16}
            textAnchor={anchor(x(best))}
          >
            {formatKg(max)}
          </SvgText>
          <Label x={points.length === 1 ? width / 2 : 0} anchor={points.length === 1 ? 'middle' : 'start'} text={points[0].label} />
          {points.length > 1 && <Label x={width} anchor="end" text={points[points.length - 1].label} />}
        </Svg>
      )}
    </View>
  );
}

function Label({ x, anchor, text }: { x: number; anchor: 'start' | 'middle' | 'end'; text: string }) {
  return (
    <SvgText x={x} y={HEIGHT - 4} fill={colors.sageMuted} fontFamily={fontFamily[500]} fontSize={14} textAnchor={anchor}>
      {text}
    </SvgText>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT, marginTop: 12 },
});
