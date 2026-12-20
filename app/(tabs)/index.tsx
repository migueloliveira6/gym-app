import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listRoutines, type RoutineSummary } from '@/db/repos/routines';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, spacing } from '@/ui/theme';

export default function HomeScreen() {
  const db = useDb();
  const [routines, setRoutines] = useState<RoutineSummary[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      listRoutines(db).then((rows) => current && setRoutines(rows));
      return () => {
        current = false;
      };
    }, [db]),
  );

  return (
    <Screen title="Início">
      <View style={styles.sectionHeader}>
        <Text style={styles.section}>Rotinas</Text>
        <Button label="Nova rotina" variant="secondary" onPress={() => router.push('/routine/new')} />
      </View>
      <FlatList
        data={routines ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={routines ? <Text style={styles.empty}>Ainda não tens rotinas.</Text> : undefined}
        renderItem={({ item }) => <RoutineCard routine={item} />}
      />
    </Screen>
  );
}

function RoutineCard({ routine }: { routine: RoutineSummary }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardText}>
        <Text style={styles.cardTitle}>{routine.name}</Text>
        <Text style={styles.cardSubtitle} numberOfLines={2}>
          {routine.exerciseNames.length ? routine.exerciseNames.join(', ') : 'Sem exercícios'}
        </Text>
      </View>
      <Button
        label="Editar"
        variant="secondary"
        onPress={() => router.push({ pathname: '/routine/[id]', params: { id: routine.id } })}
        accessibilityLabel={`Editar ${routine.name}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { color: colors.text, fontSize: 20, fontWeight: '600' },
  list: { gap: spacing.sm, paddingBottom: spacing.lg },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: spacing.md,
  },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  cardSubtitle: { color: colors.textMuted, fontSize: 13 },
});
