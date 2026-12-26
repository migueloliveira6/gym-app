import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { Db } from '@/db/Db';
import { useDb } from '@/db/DbContext';
import { listExercises, type Exercise } from '@/db/repos/exercises';
import { bestE1rmByExercise, lastDoneByExercise, type LastDone } from '@/db/repos/history';
import { toLisbonDate } from '@/domain/dates';
import { formatKg } from '@/domain/format';
import { daysAgoLabel, daysBetween } from '@/domain/trainingDays';
import { valuesText } from '@/domain/workoutFlow';

import { Button, ChipPicker } from './controls';
import { fontFamily } from './fonts';
import { ExerciseThumb } from './ExercisePhotos';
import { HalvesList } from './Halves';
import { Icon } from './Icon';
import { count, EQUIPMENT_OPTIONS, equipmentLabel, MUSCLE_OPTIONS, muscleLabel } from './labels';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { colors, touchTarget } from './theme';
import { useFocusData } from './useFocusData';

export type ExerciseFilter = { muscle: string | null; equipment: string | null };
export const NO_FILTER: ExerciseFilter = { muscle: null, equipment: null };

async function loadDone(db: Db) {
  const [best, last] = await Promise.all([bestE1rmByExercise(db), lastDoneByExercise(db)]);
  return { best, last };
}

/** The exercises, the ones already done first, with the search and the filters at the bottom. */
export function ExerciseBrowser({
  bar,
  onPick,
  filter,
  onFilter,
  tab = false,
  autoFocus = false,
}: {
  bar: ReactNode;
  onPick: (exercise: Exercise) => void;
  filter: ExerciseFilter;
  onFilter: (filter: ExerciseFilter) => void;
  tab?: boolean;
  autoFocus?: boolean;
}) {
  const db = useDb();
  const [query, setQuery] = useState('');
  const { muscle, equipment } = filter;
  const history = useFocusData(useCallback(() => loadDone(db), [db]));
  const exercises = useFocusData(
    useCallback(
      () => listExercises(db, { query, muscleGroup: muscle ?? undefined, equipment: equipment ?? undefined }),
      [db, query, muscle, equipment],
    ),
  );
  const total = count(exercises?.length ?? 0, 'exercício', 'exercícios');

  const last = history?.last ?? {};
  const done = (exercises ?? []).filter((e) => last[e.id]).sort((a, b) => last[b.id].startedAt.localeCompare(last[a.id].startedAt));
  const others = (exercises ?? []).filter((e) => !last[e.id]);
  /** The title over the first row of each group; none until something was done. */
  const titleAt = (index: number) => {
    if (done.length === 0) return null;
    return index === 0 ? 'Já fizeste' : index === done.length ? 'Todos os outros' : null;
  };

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
      data={history ? [...done, ...others] : []}
      extraData={history}
      keyExtractor={(e) => e.id}
      empty={exercises && history && <Text color={colors.textMuted}>Nenhum exercício encontrado.</Text>}
      renderItem={(exercise, index) => (
        <>
          {titleAt(index) && (
            <Text size={20} weight={700} accessibilityRole="header" style={index > 0 && styles.secondTitle}>
              {titleAt(index)}
            </Text>
          )}
          <ExerciseRow
            exercise={exercise}
            best={history?.best[exercise.id]}
            last={last[exercise.id]}
            first={index === 0 || titleAt(index) !== null}
            onPress={() => onPick(exercise)}
          />
        </>
      )}
      footer={
        <View style={styles.footer}>
          <View style={styles.search}>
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
            <View style={styles.searchIcon}>
              <Icon name="search" size={20} color={colors.sageMuted} />
            </View>
          </View>
          <Filters filter={filter} onFilter={onFilter} total={total} />
        </View>
      }
    />
  );
}

/** "Há 2 dias, 80 kg × 5". */
function lastText({ startedAt, weightKg, reps }: LastDone): string {
  const days = daysBetween(toLisbonDate(startedAt), toLisbonDate(new Date().toISOString()));
  return `${daysAgoLabel(days)}, ${valuesText({ weightKg: weightKg || null, reps })}`;
}

function ExerciseRow({
  exercise,
  best,
  last,
  first,
  onPress,
}: {
  exercise: Exercise;
  best?: number;
  last?: LastDone;
  first: boolean;
  onPress: () => void;
}) {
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
      <ExerciseThumb id={exercise.id} />
      <View style={styles.rowText}>
        <Text size={17} weight={600} numberOfLines={2}>
          {exercise.name}
        </Text>
        <Text size={14} color={colors.textMuted}>
          {details.filter(Boolean).join(', ')}
        </Text>
        {last && (
          <Text size={14} color={colors.textMuted} tabular>
            {lastText(last)}
          </Text>
        )}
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
  secondTitle: { marginTop: 24 },
  row: { minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  pressed: { opacity: 0.6 },
  rowText: { flex: 1 },
  footer: { flexDirection: 'row', gap: 8 },
  search: { flex: 1, justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 16, pointerEvents: 'none' },
  input: {
    width: '100%',
    height: touchTarget,
    paddingLeft: 46,
    paddingRight: 16,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.text,
    color: colors.ink,
    fontFamily: fontFamily[500],
    fontSize: 16,
  },
  filterButton: { paddingHorizontal: 18 },
  sheetTitle: { paddingTop: 12, paddingBottom: 4 },
  sheetButtons: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingBottom: 6 },
  grow: { flex: 1 },
});
