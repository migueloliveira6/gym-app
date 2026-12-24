import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listWorkouts, monthTotals, type MonthTotal, type WorkoutListItem } from '@/db/repos/history';
import { formatLisbonDate, formatWeekday, monthName, toLisbonDate } from '@/domain/dates';
import { formatDurationShort, formatVolume } from '@/domain/format';
import { Button } from '@/ui/controls';
import { HalvesList, TopBar } from '@/ui/Halves';
import { count } from '@/ui/labels';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';

const PAGE = 30;

const totals = (m: MonthTotal) => `${count(m.workouts, 'treino', 'treinos')}, ${formatVolume(m.volumeKg)} kg`;
const monthOf = (workout: WorkoutListItem) => toLisbonDate(workout.startedAt).slice(0, 7);

/** Finished workouts by month, newest first; loads more as you scroll. */
export default function HistoryScreen() {
  const db = useDb();
  const [items, setItems] = useState<WorkoutListItem[] | null>(null);
  const [months, setMonths] = useState<MonthTotal[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const loadingMore = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([listWorkouts(db, { limit: PAGE }), monthTotals(db)]).then(([rows, byMonth]) => {
        if (!current) return;
        setItems(rows);
        setMonths(byMonth);
        setHasMore(rows.length === PAGE);
      });
      return () => {
        current = false;
      };
    }, [db]),
  );

  async function loadMore() {
    if (!items?.length || !hasMore || loadingMore.current) return;
    loadingMore.current = true;
    const rows = await listWorkouts(db, { limit: PAGE, beforeIso: items[items.length - 1].startedAt });
    setItems([...items, ...rows]);
    setHasMore(rows.length === PAGE);
    loadingMore.current = false;
  }

  const thisYear = toLisbonDate(new Date().toISOString()).slice(0, 4);
  const latest = months[0];

  return (
    <HalvesList
      tab
      bar={<TopBar title="Histórico" />}
      top={
        <>
          <Text size={latest ? 40 : 32} weight={800} color={colors.ink} style={styles.headline}>
            {latest ? monthName(latest.month, thisYear) : items ? 'Ainda não terminaste nenhum treino.' : ' '}
          </Text>
          {latest && <Text color={colors.sageMuted}>{totals(latest)}</Text>}
        </>
      }
      data={items ?? []}
      keyExtractor={(w) => w.id}
      onEndReached={loadMore}
      empty={
        items && (
          <View style={styles.empty}>
            <Text color={colors.textMuted}>Os treinos aparecem aqui quando os terminas.</Text>
            <Button label="Começar treino" onPress={() => router.navigate('/')} />
          </View>
        )
      }
      renderItem={(workout, index) => {
        const month = monthOf(workout);
        const total = months.find((m) => m.month === month);
        const newMonth = index > 0 && month !== monthOf(items![index - 1]);
        return (
          <>
            {newMonth && total && (
              <View style={styles.month}>
                <Text size={20} weight={700} accessibilityRole="header">
                  {monthName(month, thisYear)}
                </Text>
                <Text size={14} color={colors.textMuted}>
                  {totals(total)}
                </Text>
              </View>
            )}
            <WorkoutRow workout={workout} first={index === 0 || newMonth} />
          </>
        );
      }}
    />
  );
}

function WorkoutRow({ workout, first }: { workout: WorkoutListItem; first: boolean }) {
  const date = toLisbonDate(workout.startedAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${workout.name}, ${formatLisbonDate(workout.startedAt)}`}
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: workout.id } })}
      style={({ pressed }) => [styles.row, !first && styles.line, pressed && styles.pressed]}
    >
      <View style={styles.day}>
        <Text size={26} weight={800} tabular style={styles.dayNumber}>
          {Number(date.slice(8))}
        </Text>
        <Text size={14} color={colors.textMuted}>
          {formatWeekday(date)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text size={17} weight={700} numberOfLines={1}>
          {workout.name}
        </Text>
        <Text size={14} tabular>
          {`${formatDurationShort(workout.durationSeconds)}, ${formatVolume(workout.volumeKg)} kg, ${count(workout.setCount, 'série', 'séries')}`}
        </Text>
        <Text size={14} color={colors.textMuted} numberOfLines={1}>
          {workout.exerciseNames.join(', ')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headline: { marginTop: 6 },
  empty: { gap: 20, alignItems: 'flex-start' },
  month: { paddingTop: 24, paddingBottom: 6 },
  row: { minHeight: 84, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 16 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  pressed: { opacity: 0.6 },
  day: { width: 40, alignItems: 'center' },
  dayNumber: { lineHeight: 28 },
  text: { flex: 1 },
});
