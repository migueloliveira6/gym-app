import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { newId } from '@/db/ids';
import type { Exercise } from '@/db/repos/exercises';
import { createRoutine, deleteRoutine, getRoutine, updateRoutine, type RoutineItemInput } from '@/db/repos/routines';
import { formatDuration } from '@/domain/format';
import { showAlert } from '@/ui/alert';
import { Button, IconButton, Stepper, TextButton } from '@/ui/controls';
import { ExercisePicker } from '@/ui/ExercisePicker';
import { goBack } from '@/ui/goBack';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { count } from '@/ui/labels';
import { Menu, type MenuItem } from '@/ui/Menu';
import { NameInput } from '@/ui/NameInput';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';

type EditorItem = RoutineItemInput & { key: string; exerciseName: string };

const NEW_ITEM_DEFAULTS = { targetSets: 3, targetReps: 10, restSeconds: 90 };

const describe = (item: EditorItem) =>
  `${item.targetSets} × ${item.targetReps}, ${item.restSeconds ? `descanso ${formatDuration(item.restSeconds)}` : 'sem descanso'}`;

/** Edits the routine with this id, or creates one when the id is "new". One exercise is open at a time. */
export default function RoutineEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const db = useDb();
  const [name, setName] = useState('');
  const [items, setItems] = useState<EditorItem[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [openKey, setOpenKey] = useState<string | null>(null);
  /** The ⋯ that is open: the routine's own, or an item's key. */
  const [menu, setMenu] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);

  useEffect(() => {
    if (isNew) return;
    getRoutine(db, id).then((routine) => {
      if (routine) {
        setName(routine.name);
        setItems(routine.items.map(({ id: key, position: _position, ...item }) => ({ key, ...item })));
      }
      setLoaded(true);
    });
  }, [db, id, isNew]);

  const update = (key: string, patch: Partial<EditorItem>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const move = (index: number, by: -1 | 1) =>
    setItems((current) => {
      const target = index + by;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  function add(exercise: Exercise) {
    setPicking(false);
    const key = newId();
    setItems((current) => [...current, { key, exerciseId: exercise.id, exerciseName: exercise.name, ...NEW_ITEM_DEFAULTS }]);
    setOpenKey(key); // to set its sets right away
  }

  async function save() {
    if (saving.current) return;
    if (name.trim() === '') {
      setError('Dá um nome à rotina.');
      return;
    }
    const input = {
      name,
      items: items.map(({ exerciseId, targetSets, targetReps, restSeconds }) => ({ exerciseId, targetSets, targetReps, restSeconds })),
    };
    saving.current = true;
    try {
      if (isNew) await createRoutine(db, input);
      else await updateRoutine(db, id, input);
      goBack();
    } catch {
      setError('Não foi possível guardar a rotina.');
      saving.current = false;
    }
  }

  function confirmDelete() {
    showAlert('Apagar rotina?', 'Os treinos já feitos com esta rotina ficam no histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await deleteRoutine(db, id);
          goBack();
        },
      },
    ]);
  }

  function itemMenu(item: EditorItem): MenuItem[] {
    const index = items.indexOf(item);
    const actions: MenuItem[] = [];
    if (index > 0) actions.push({ label: 'Subir', onPress: () => move(index, -1) });
    if (index < items.length - 1) actions.push({ label: 'Descer', onPress: () => move(index, 1) });
    const remove = () => setItems((current) => current.filter((i) => i.key !== item.key));
    actions.push({ label: 'Remover da rotina', danger: true, onPress: remove });
    return actions;
  }

  if (!loaded) return <View style={styles.loading} />;

  const menuItem = items.find((i) => i.key === menu);
  const sets = items.reduce((sum, i) => sum + i.targetSets, 0);

  return (
    <>
      <HalvesScroll
        bar={
          <TopBar
            back
            title="Rotina"
            actions={
              <>
                {!isNew && <IconButton label="Mais opções" icon="more" color={colors.ink} onPress={() => setMenu('routine')} />}
                <View style={styles.save}>
                  <TextButton label="Guardar" color={colors.ink} onPress={save} />
                </View>
              </>
            }
          />
        }
        top={
          <>
            <NameInput
              accessibilityLabel="Nome da rotina"
              value={name}
              onChangeText={(text) => {
                setName(text);
                setError(null);
              }}
              placeholder="Nome da rotina"
            />
            <Text color={error ? colors.dangerOnSage : colors.sageMuted} weight={error ? 700 : 500} style={styles.subtitle} accessibilityLiveRegion="polite">
              {error ?? (items.length ? `${count(items.length, 'exercício', 'exercícios')}, ${count(sets, 'série', 'séries')}` : 'Sem exercícios')}
            </Text>
          </>
        }
      >
        <View style={styles.list}>
          {items.map((item) => (
            <ItemCard
              key={item.key}
              item={item}
              open={item.key === openKey}
              onToggle={() => setOpenKey(item.key === openKey ? null : item.key)}
              onMenu={() => setMenu(item.key)}
              onChange={(patch) => update(item.key, patch)}
            />
          ))}
        </View>
        <Button label="Adicionar exercício" icon="plus" variant="secondary" onPress={() => setPicking(true)} />
      </HalvesScroll>
      <Menu
        visible={menu !== null}
        onClose={() => setMenu(null)}
        sections={[
          menuItem
            ? { title: menuItem.exerciseName, items: itemMenu(menuItem) }
            : { title: name, items: [{ label: 'Apagar rotina', danger: true, onPress: confirmDelete }] },
        ]}
      />
      <ExercisePicker visible={picking} onPick={add} onClose={() => setPicking(false)} filters />
    </>
  );
}

/** An exercise in one line; open, its sets, reps and rest can be changed. */
function ItemCard({
  item,
  open,
  onToggle,
  onMenu,
  onChange,
}: {
  item: EditorItem;
  open: boolean;
  onToggle: () => void;
  onMenu: () => void;
  onChange: (patch: Partial<EditorItem>) => void;
}) {
  const muted = open ? colors.activeMuted : colors.textMuted;
  const stepper = { name: item.exerciseName, labelColor: colors.activeMuted };
  return (
    <View style={[styles.card, open && styles.cardOpen]}>
      <View style={styles.cardHead}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.exerciseName}, ${describe(item)}`}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          style={({ pressed }) => [styles.cardText, pressed && styles.pressed]}
        >
          <Text size={17} weight={700} numberOfLines={2}>
            {item.exerciseName}
          </Text>
          {!open && (
            <Text size={14} color={muted} tabular>
              {describe(item)}
            </Text>
          )}
        </Pressable>
        <IconButton label={`Mover ou remover ${item.exerciseName}`} icon="more" color={muted} onPress={onMenu} />
      </View>
      {open && (
        <>
          <Stepper label="Séries" {...stepper} value={item.targetSets} min={1} max={20} onChange={(targetSets) => onChange({ targetSets })} />
          <Stepper label="Reps" {...stepper} value={item.targetReps} min={1} max={100} onChange={(targetReps) => onChange({ targetReps })} />
          <Stepper
            label="Descanso"
            {...stepper}
            value={item.restSeconds}
            min={0}
            max={600}
            step={15}
            format={formatDuration}
            onChange={(restSeconds) => onChange({ restSeconds })}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.sage },
  save: { marginRight: 6 },
  subtitle: { marginTop: 8 },
  list: { gap: 8, marginBottom: 12 },
  card: { borderRadius: 20, backgroundColor: colors.card, paddingLeft: 18, paddingRight: 4 },
  cardOpen: { backgroundColor: colors.active, paddingBottom: 8 },
  cardHead: { minHeight: 64, flexDirection: 'row', alignItems: 'center' },
  cardText: { flex: 1, minHeight: 64, paddingVertical: 8, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
