import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';

import type { GridDay } from '@/domain/trainingDays';

import { fontFamily } from './fonts';
import { colors } from './theme';

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const WIDTH = 350;
const HEIGHT = 196;
const x = (week: number) => 37 + week * 27.3;
const y = (day: number) => 12 + day * 28.6;

/** One dot per day of the last weeks (columns), Monday at the top: full when trained, a ring around today. */
export function DotField({ weeks }: { weeks: GridDay[][] }) {
  return (
    <View aria-hidden style={styles.field}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {WEEKDAYS.map((name, d) => (
          <SvgText key={d} x={0} y={y(d) + 5} fontSize={14} fontFamily={fontFamily[600]} fill={colors.sageMuted}>
            {name}
          </SvgText>
        ))}
        {weeks.map((days, w) => days.map((day, d) => <Dot key={day.date} day={day} cx={x(w)} cy={y(d)} thisWeek={w === weeks.length - 1} />))}
      </Svg>
    </View>
  );
}

function Dot({ day, cx, cy, thisWeek }: { day: GridDay; cx: number; cy: number; thisWeek: boolean }) {
  const done = day.state === 'done';
  const fill = !done ? colors.sageDot : thisWeek ? colors.ink : colors.active;
  if (day.today) {
    return (
      <>
        <Circle cx={cx} cy={cy} r={10} fill="none" stroke={colors.ink} strokeWidth={2.5} />
        {done && <Circle cx={cx} cy={cy} r={6} fill={fill} />}
      </>
    );
  }
  return <Circle cx={cx} cy={cy} r={done ? 11.5 : day.state === 'future' ? 2 : 4} fill={fill} />;
}

const styles = StyleSheet.create({ field: { width: '100%', aspectRatio: WIDTH / HEIGHT } });
