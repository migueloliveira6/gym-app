import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { formatKg } from '@/domain/format';

import { colors } from './theme';

const HEIGHT = 180;
const PAD = { left: 44, right: 16, top: 16, bottom: 26 };

/** A simple line chart: one dot per point, the lowest and highest value on the left, first and last label below. */
export function LineChart({
  points,
  accessibilityLabel,
}: {
  points: { label: string; value: number }[];
  accessibilityLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const margin = (max - min || max || 1) * 0.1;
  const low = min - margin;
  const high = max + margin;

  const innerWidth = Math.max(0, width - PAD.left - PAD.right);
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerWidth / 2 : (i * innerWidth) / (points.length - 1));
  const y = (v: number) => PAD.top + ((high - v) / (high - low)) * innerHeight;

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
          {[max, min].map((v) => (
            <Line key={`grid-${v}`} x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke={colors.border} strokeWidth={1} />
          ))}
          <SvgText x={PAD.left - 6} y={y(max) + 4} fill={colors.textMuted} fontSize={11} textAnchor="end">
            {formatKg(max)}
          </SvgText>
          {min !== max && (
            <SvgText x={PAD.left - 6} y={y(min) + 4} fill={colors.textMuted} fontSize={11} textAnchor="end">
              {formatKg(min)}
            </SvgText>
          )}
          <Polyline
            points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}
            fill="none"
            stroke={colors.accent}
            strokeWidth={2.5}
          />
          {points.map((p, i) => (
            <Circle key={i} cx={x(i)} cy={y(p.value)} r={4} fill={colors.accent} />
          ))}
          <SvgText x={x(0)} y={HEIGHT - 6} fill={colors.textMuted} fontSize={11} textAnchor={points.length === 1 ? 'middle' : 'start'}>
            {points[0].label}
          </SvgText>
          {points.length > 1 && (
            <SvgText x={x(points.length - 1)} y={HEIGHT - 6} fill={colors.textMuted} fontSize={11} textAnchor="end">
              {points[points.length - 1].label}
            </SvgText>
          )}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT, backgroundColor: colors.surface, borderRadius: 14 },
});
