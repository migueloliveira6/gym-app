import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDb } from '@/db/DbContext';
import { listExercises, type Exercise } from '@/db/repos/exercises';

import { Button } from './controls';
import { equipmentLabel, muscleLabel } from './labels';
import { colors, spacing, touchTarget } from './theme';

/** Full-screen exercise search; calls onPick with the chosen exercise. */
export function ExercisePicker({
  visible,
  onPick,
  onClose,
}: {
  visible: boolean;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}) {
  const db = useDb();
  const [query, setQuery] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]);

  useEffect(() => {
    if (!visible) return;
    let current = true;
    listExercises(db, { query }).then((rows) => current && setExercises(rows));
    return () => {
      current = false;
    };
  }, [db, query, visible]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Pesquisar exercícios"
            placeholderTextColor={colors.textMuted}
            style={styles.search}
            autoCorrect={false}
            autoFocus
          />
          <Button label="Fechar" variant="secondary" onPress={onClose} />
        </View>
        <FlatList
          data={exercises}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.name}
              onPress={() => {
                setQuery('');
                onPick(item);
              }}
              style={styles.row}
            >
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.subtitle}>
                {[muscleLabel(item.muscleGroup), item.equipment && equipmentLabel(item.equipment)].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: spacing.md },
  header: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  search: {
    flex: 1,
    minHeight: touchTarget,
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  row: { minHeight: touchTarget + 8, paddingVertical: spacing.sm, justifyContent: 'center' },
  name: { color: colors.text, fontSize: 16 },
  subtitle: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
