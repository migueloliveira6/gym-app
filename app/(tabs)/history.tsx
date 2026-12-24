import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listWorkouts, type WorkoutListItem } from '@/db/repos/history';
import { formatLisbonDate, formatLisbonDateTime } from '@/domain/dates';
import { formatDurationShort, formatKg } from '@/domain/format';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, spacing, tabularNums } from '@/ui/theme';

const PAGE = 30;

/** Finished workouts, newest first; loads more as you scroll. */
export default function HistoryScreen() {
  const db = useDb();
  const [items, setItems] = useState<WorkoutListItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const loadingMore = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      listWorkouts(db, { limit: PAGE }).then((rows) => {
        if (!current) return;
        setItems(rows);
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

  return (
    <Screen tab title="Histórico">
      <FlatList
        data={items ?? []}
        keyExtractor={(w) => w.id}
        contentContainerStyle={styles.list}
        onEndReached={loadMore}
        ListEmptyComponent={
          items ? (
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>Ainda não terminaste nenhum treino.</Text>
              <Text style={styles.emptyHint}>Os treinos aparecem aqui quando os terminas.</Text>
              <Button label="Começar treino" onPress={() => router.navigate('/')} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <WorkoutCard workout={item} />}
      />
    </Screen>
  );
}

function WorkoutCard({ workout }: { workout: WorkoutListItem }) {
  const sets = `${workout.setCount} ${workout.setCount === 1 ? 'série' : 'séries'}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${workout.name}, ${formatLisbonDate(workout.startedAt)}`}
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: workout.id } })}
      style={styles.card}
    >
      <Text style={styles.title}>{workout.name}</Text>
      <Text style={styles.muted}>{formatLisbonDateTime(workout.startedAt)}</Text>
      <Text style={[styles.stats, tabularNums]}>
        {formatDurationShort(workout.durationSeconds)} · {formatKg(workout.volumeKg)} kg · {sets}
      </Text>
      <Text style={styles.muted} numberOfLines={2}>
        {workout.exerciseNames.join(', ')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, paddingBottom: spacing.lg },
  empty: { color: colors.text, textAlign: 'center', fontSize: 16 },
  emptyHint: { color: colors.textMuted, textAlign: 'center' },
  emptyBox: { gap: spacing.sm, marginTop: spacing.lg, alignItems: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: 2 },
  title: { color: colors.text, fontSize: 17, fontWeight: '600' },
  muted: { color: colors.textMuted, fontSize: 13 },
  stats: { color: colors.text, fontSize: 14, marginTop: 2 },
});
