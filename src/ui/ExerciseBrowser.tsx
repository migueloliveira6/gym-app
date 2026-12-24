import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { Db } from '@/db/Db';
import { useDb } from '@/db/DbContext';
import { listExercises, type Exercise } from '@/db/repos/exercises';
import { bestE1rmByExercise } from '@/db/repos/history';
import { formatKg } from '@/domain/format';

import { Button, ChipPicker } from './controls';
import { fontFamily } from './fonts';
import { HalvesList } from './Halves';
import { Icon } from './Icon';
import { count, EQUIPMENT_OPTIONS, equipmentLabel, MUSCLE_OPTIONS, muscleLabel } from './labels';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { colors, touchTarget } from './theme';
import { useFocusData } from './useFocusData';

export type ExerciseFilter = { muscle: string | null; equipment: string | null };
export const NO_FILTER: ExerciseFilter = { muscle: null, equipment: null };

const loadBest = (db: Db) => bestE1rmByExercise(db);

/** The exercises with their best e1RM, and the search at the bottom. With `onFilter`, also the muscle and equipment filters. */
export function ExerciseBrowser({
  bar,
  onPick,
  filter = NO_FILTER,
  onFilter,
  tab = false,
  autoFocus = false,
}: {
  bar: ReactNode;
  onPick: (exercise: Exercise) => void;
  filter?: ExerciseFilter;
  onFilter?: (filter: ExerciseFilter) => void;
  tab?: boolean;
  autoFocus?: boolean;
}) {
  const db = useDb();
  const [query, setQuery] = useState('');
  const { muscle, equipment } = filter;
  const best = useFocusData(useCallback(() => loadBest(db), [db]));
  const exercises = useFocusData(
    useCallback(
      () => listExercises(db, { query, muscleGroup: muscle ?? undefined, equipment: equipment ?? undefined }),
      [db, query, muscle, equipment],
    ),
  );
  const total = count(exercises?.length ?? 0, 'exercício', 'exercícios');

  return (
    <HalvesList
      tab={tab}
      bar={bar}
      top={
        <>
          <Text size={40} weight={800} color={colors.ink} style={styles.headline}>
            {muscle ? muscleLabel(muscle) : 'Todos'}
          </Text>
          <Text color={colors.sageMuted}>
            {exercises ? `${total}, ${equipment ? equipmentLabel(equipment) : 'todo o equipamento'}` : ' '}
          </Text>
        </>
      }
      data={exercises ?? []}
      extraData={best}
      keyExtractor={(e) => e.id}
      empty={exercises && <Text color={colors.textMuted}>Nenhum exercício encontrado.</Text>}
      renderItem={(exercise, index) => (
        <ExerciseRow exercise={exercise} best={best?.[exercise.id]} first={index === 0} onPress={() => onPick(exercise)} />
      )}
      footer={
        <View style={styles.footer}>
          <View style={styles.search}>
            <Icon name="search" size={20} color={colors.sageMuted} />
            <TextInput
              accessibilityLabel="Pesquisar exercícios"
              value={query}
              onChangeText={setQuery}
              placeholder="Pesquisar"
              placeholderTextColor={colors.sageMuted}
              style={styles.input}
              autoCorrect={false}
              autoFocus={autoFocus}
              returnKeyType="search"
            />
          </View>
          {onFilter && <Filters filter={filter} onFilter={onFilter} total={total} />}
        </View>
      }
    />
  );
}

function ExerciseRow({ exercise, best, first, onPress }: { exercise: Exercise; best?: number; first: boolean; onPress: () => void }) {
  const details = [
    muscleLabel(exercise.muscleGroup),
    exercise.equipment && equipmentLabel(exercise.equipment),
    exercise.isCustom && 'Personalizado',
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={exercise.name}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.line, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text size={17} weight={600} numberOfLines={2}>
          {exercise.name}
        </Text>
        <Text size={14} color={colors.textMuted}>
          {details.filter(Boolean).join(', ')}
        </Text>
      </View>
      {best !== undefined && (
        <Text weight={700} color={colors.sage} tabular accessibilityLabel={`1RM estimado ${formatKg(best)} kg`}>
          {`${formatKg(best)} kg`}
        </Text>
      )}
    </Pressable>
  );
}

/** The button says which filters are on; the sheet it opens changes the list behind it as you choose. */
function Filters({ filter, onFilter, total }: { filter: ExerciseFilter; onFilter: (filter: ExerciseFilter) => void; total: string }) {
  const [open, setOpen] = useState(false);
  const on = [filter.muscle && muscleLabel(filter.muscle), filter.equipment && equipmentLabel(filter.equipment)].filter(
    (label) => label !== null,
  );
  return (
    <>
      <Button
        label={on.length === 0 ? 'Filtros' : on.length === 1 ? on[0] : `${on.length} filtros`}
        accessibilityLabel={on.length ? `Filtros: ${on.join(', ')}` : 'Filtros'}
        icon="filter"
        variant={on.length ? 'primary' : 'secondary'}
        onPress={() => setOpen(true)}
        style={styles.filterButton}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        footer={
          <View style={styles.sheetButtons}>
            {on.length > 0 && <Button label="Limpar filtros" variant="secondary" onPress={() => onFilter(NO_FILTER)} />}
            <Button label={`Ver ${total}`} onPress={() => setOpen(false)} style={styles.grow} />
          </View>
        }
      >
        <Text size={15} weight={600} color={colors.sage} style={styles.sheetTitle}>
          Músculo
        </Text>
        <ChipPicker wrap options={MUSCLE_OPTIONS} value={filter.muscle} onChange={(muscle) => onFilter({ ...filter, muscle })} />
        <Text size={15} weight={600} color={colors.sage} style={styles.sheetTitle}>
          Equipamento
        </Text>
        <ChipPicker wrap options={EQUIPMENT_OPTIONS} value={filter.equipment} onChange={(equipment) => onFilter({ ...filter, equipment })} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  headline: { marginTop: 6 },
  row: { minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  pressed: { opacity: 0.6 },
  rowText: { flex: 1 },
  footer: { flexDirection: 'row', gap: 8 },
  search: {
    flex: 1,
    height: touchTarget,
    paddingLeft: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.text,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: touchTarget,
    paddingRight: 16,
    borderTopRightRadius: touchTarget / 2,
    borderBottomRightRadius: touchTarget / 2,
    color: colors.ink,
    fontFamily: fontFamily[500],
    fontSize: 16,
  },
  filterButton: { paddingHorizontal: 18 },
  sheetTitle: { paddingTop: 12, paddingBottom: 4 },
  sheetButtons: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingBottom: 6 },
  grow: { flex: 1 },
});
