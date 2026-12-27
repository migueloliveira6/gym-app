import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { MAX_REPS, MAX_WEIGHT_KG, type ActiveExercise, type ActiveSet } from '@/db/repos/workouts';
import { formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { BODYWEIGHT_EQUIPMENT, setTitle, shownValues, workingNumber } from '@/domain/workoutFlow';
import { useActiveWorkoutStore } from '@/state/useActiveWorkout';

import { TextButton } from '../controls';
import { fontFamily } from '../fonts';
import { Icon, type IconName } from '../Icon';
import { Text } from '../Text';
import { colors, tabularNums } from '../theme';
import { useKeyboardOpen } from '../useKeyboardOpen';
import { useWorkoutSizes } from './layout';

type Values = { weightKg: number; reps: number };
type FieldState = 'ok' | 'missing' | 'invalid';

const WEIGHT_STEP = 2.5;
const LATE_TAP_MS = 600;

const MESSAGES = {
  weight: { missing: 'Falta o peso.', invalid: `O peso tem de estar entre 0 e ${MAX_WEIGHT_KG} kg.` },
  reps: { missing: 'Faltam as reps.', invalid: `As reps têm de ser um número inteiro entre 1 e ${MAX_REPS}.` },
};

const validWeight = (v: number | null): v is number => v !== null && v <= MAX_WEIGHT_KG;
const validReps = (v: number | null): v is number => v !== null && Number.isInteger(v) && v <= MAX_REPS;

/**
 * The set being filled in: weight and reps in big, with − and +, and ✓. A done set can be
 * corrected here too; then ✓ is "Desfazer". Use it with `key={set.id}`: what is typed belongs to
 * one set. Every valid change is saved at once; a suggested value only with ✓ or once changed.
 */
export function SetPad({
  exercise,
  set,
  previous,
  coached,
  onPrevious,
  onNext,
  onContinue,
}: {
  exercise: ActiveExercise;
  set: ActiveSet;
  /** Last session's working sets of this exercise. */
  previous: Values[];
  /** `previous` is what the coach suggests, not last time. */
  coached: boolean;
  /** To the exercise before / after; undefined at the ends. */
  onPrevious?: () => void;
  onNext?: () => void;
  /** Back to following the workout, after correcting a done set. */
  onContinue: () => void;
}) {
  const store = useActiveWorkoutStore();
  const sizes = useWorkoutSizes();
  const typing = useKeyboardOpen();
  const [shown] = useState(() => shownValues(exercise, set, previous));
  const [weight, setWeight] = useState({ text: toText(shown.weightKg), suggested: shown.suggested.weightKg, state: 'ok' as FieldState });
  const [reps, setReps] = useState({ text: toText(shown.reps), suggested: shown.suggested.reps, state: 'ok' as FieldState });
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const busy = useRef(false);

  const done = set.completedAt !== null;
  const bodyweight = exercise.equipment === BODYWEIGHT_EQUIPMENT;
  const { number, total } = workingNumber(exercise, set.id);
  const title = setTitle(exercise, set.id);
  const where = `${title.toLowerCase()}, ${exercise.exerciseName}`;
  const lastTime = set.isWarmup || done ? undefined : previous[number - 1];

  /** One write at a time, in order: each reads the set before changing it. */
  function save(patch: Partial<Values>) {
    writes.current = writes.current.then(() => store.getState().updateSet(set.id, patch)).catch(() => {});
  }

  function changeWeight(text: string) {
    const value = parseDecimal(text);
    let state: FieldState = 'ok';
    if (value !== null && !validWeight(value)) state = 'invalid';
    else if (value === 0 && done && !bodyweight) state = 'missing'; // would take the set out of records and volume
    setWeight({ text, suggested: false, state });
    if (value !== null && state === 'ok') save({ weightKg: value });
  }

  function changeReps(text: string) {
    const value = parseDecimal(text);
    const state = value !== null && (!validReps(value) || (value === 0 && done)) ? 'invalid' : 'ok';
    setReps({ text, suggested: false, state });
    if (value !== null && state === 'ok') save({ reps: value });
  }

  const step = (text: string, by: number, min: number, max: number) =>
    formatKg(Math.min(max, Math.max(min, (parseDecimal(text) ?? 0) + by)));

  /** A done set always keeps valid values: leaving the field empty or wrong brings the saved one back. */
  function restore() {
    if (!done) return;
    if (weight.state !== 'ok' || parseDecimal(weight.text) === null) setWeight({ text: toText(set.weightKg), suggested: false, state: 'ok' });
    if (reps.state !== 'ok' || parseDecimal(reps.text) === null) setReps({ text: toText(set.reps), suggested: false, state: 'ok' });
  }

  function copyLastTime() {
    if (!lastTime) return;
    setWeight({ text: toText(lastTime.weightKg), suggested: false, state: 'ok' });
    setReps({ text: toText(lastTime.reps), suggested: false, state: 'ok' });
    save(lastTime);
  }

  async function complete() {
    const kg = parseDecimal(weight.text);
    const count = parseDecimal(reps.text);
    const weightMissing = bodyweight ? kg !== null && !validWeight(kg) : !validWeight(kg) || kg === 0;
    const repsMissing = !validReps(count) || count === 0;
    setWeight((w) => ({ ...w, state: weightMissing ? 'missing' : 'ok' }));
    setReps((r) => ({ ...r, state: repsMissing ? 'missing' : 'ok' }));
    if (weightMissing || repsMissing) return;
    save({ weightKg: kg ?? 0, reps: count });
    await writes.current;
    await store.getState().completeSet(set.id);
  }

  async function toggle() {
    if (busy.current) return;
    // ✓ takes the place of "Saltar" when the rest ends: a tap that was meant for it does nothing.
    const endsAt = store.getState().restEndsAt;
    const sinceRest = endsAt === null ? -1 : Date.now() - endsAt;
    if (!done && sinceRest >= 0 && sinceRest < LATE_TAP_MS) return;
    busy.current = true;
    try {
      if (done) await store.getState().uncompleteSet(set.id);
      else await complete();
    } finally {
      busy.current = false;
    }
  }

  const message =
    weight.state !== 'ok' ? MESSAGES.weight[weight.state] : reps.state !== 'ok' ? MESSAGES.reps[reps.state] : null;
  const check = typing ? 60 : sizes.check;

  return (
    <View style={!typing && { minHeight: sizes.panel }}>
      <View style={styles.caption}>
        {message ? (
          <Text size={15} weight={600} color={colors.danger} accessibilityLiveRegion="polite" style={styles.message}>
            {message}
          </Text>
        ) : (
          <Text size={15} color={colors.textMuted}>
            {`${title}${set.isWarmup ? '' : ` de ${total}`}${done ? ', feita' : ''}`}
          </Text>
        )}
        {done && <TextButton label="Continuar" onPress={onContinue} />}
        {!message && lastTime && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Usar ${coached ? 'peso do Treinador' : 'anterior'}, ${where}`} onPress={copyLastTime} style={styles.lastTime}>
            <Text size={15} color={colors.textMuted}>
              {coached ? 'Treinador' : 'da última vez'}{' '}
              <Text size={15} weight={600} tabular>
                {`${formatKg(lastTime.weightKg)} kg × ${lastTime.reps}`}
              </Text>
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.fields, typing && styles.fieldsTyping]}>
        <Field
          label={`kg, ${where}${weight.state === 'missing' ? ' (em falta)' : ''}`}
          unit="kg"
          keyboardType="decimal-pad"
          {...weight}
          size={typing ? 44 : sizes.number}
          buttons={!typing}
          onChangeText={changeWeight}
          onBlur={restore}
          less={{ label: 'Menos peso', onPress: () => changeWeight(step(weight.text, -WEIGHT_STEP, 0, MAX_WEIGHT_KG)) }}
          more={{ label: 'Mais peso', onPress: () => changeWeight(step(weight.text, WEIGHT_STEP, 0, MAX_WEIGHT_KG)) }}
        />
        <Field
          label={`Reps, ${where}${reps.state === 'missing' ? ' (em falta)' : ''}`}
          unit="reps"
          keyboardType="number-pad"
          {...reps}
          size={typing ? 44 : sizes.number}
          buttons={!typing}
          onChangeText={changeReps}
          onBlur={restore}
          less={{ label: 'Menos reps', onPress: () => changeReps(step(reps.text, -1, 1, MAX_REPS)) }}
          more={{ label: 'Mais reps', onPress: () => changeReps(step(reps.text, 1, 1, MAX_REPS)) }}
        />
      </View>

      <View style={[styles.footer, typing && styles.footerTyping]}>
        <Arrow label="Exercício anterior" icon="left" onPress={onPrevious} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${done ? 'Desfazer' : 'Concluir'} ${where}`}
          onPress={toggle}
          style={({ pressed }) => [
            styles.check,
            { width: check, height: check, borderRadius: check / 2 },
            done && styles.undo,
            pressed && styles.pressed,
          ]}
        >
          <Icon name={done ? 'undo' : 'check'} size={check / 2} color={done ? colors.sage : colors.ink} strokeWidth={done ? 2 : 2.6} />
        </Pressable>
        <Arrow label="Exercício seguinte" icon="right" onPress={onNext} />
      </View>
    </View>
  );
}

const toText = (value: number | null) => (value === null ? '' : formatKg(value));

type FieldProps = {
  label: string;
  unit: string;
  keyboardType: 'decimal-pad' | 'number-pad';
  text: string;
  suggested: boolean;
  state: FieldState;
  size: number;
  buttons: boolean;
  onChangeText: (text: string) => void;
  onBlur: () => void;
  less: { label: string; onPress: () => void };
  more: { label: string; onPress: () => void };
};

/** One big number, to type or to change with − and +. A suggested value is shown in a quieter tone. */
function Field({ label, unit, keyboardType, text, suggested, state, size, buttons, onChangeText, onBlur, less, more }: FieldProps) {
  const color = state !== 'ok' ? colors.danger : suggested ? colors.textMuted : colors.text;
  return (
    <View style={[styles.field, !buttons && styles.fieldTyping]}>
      {buttons && <RoundButton icon="minus" {...less} />}
      <View style={styles.number}>
        <TextInput
          accessibilityLabel={label}
          value={text}
          onChangeText={onChangeText}
          onBlur={onBlur}
          keyboardType={keyboardType}
          placeholder="0"
          placeholderTextColor={colors.disabled}
          selectTextOnFocus
          maxLength={7}
          maxFontSizeMultiplier={1}
          style={[styles.input, tabularNums, { color, fontSize: size, height: size * 1.15, width: textWidth(text, size) }]}
        />
        <Text size={17} weight={600} color={colors.textMuted}>
          {unit}
        </Text>
      </View>
      {buttons && <RoundButton icon="plus" {...more} />}
    </View>
  );
}

/** Inputs don't grow with their text everywhere, and the unit has to sit right after it. */
function textWidth(text: string, size: number): number {
  const shown = text || '0';
  const separators = shown.replace(/[^.,]/g, '').length;
  return Math.ceil(((shown.length - separators) * 0.64 + separators * 0.32 + 0.12) * size);
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
      <Icon name={icon} size={24} color={colors.text} strokeWidth={2.2} />
    </Pressable>
  );
}

function Arrow({ label, icon, onPress }: { label: string; icon: IconName; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, !onPress && styles.arrowOff, pressed && styles.pressed]}
    >
      <Icon name={icon} size={24} color={onPress ? colors.text : colors.disabled} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caption: { minHeight: 48, marginTop: -8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  message: { flexShrink: 1, textAlign: 'center' },
  lastTime: { minHeight: 48, justifyContent: 'center' },
  fields: { gap: 14 },
  fieldsTyping: { flexDirection: 'row' },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldTyping: { flex: 1, justifyContent: 'center' },
  number: { flexShrink: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  input: { padding: 0, textAlign: 'center', fontFamily: fontFamily[800], includeFontPadding: false },
  round: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.active, alignItems: 'center', justifyContent: 'center' },
  footer: { flex: 1, minHeight: 100, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footerTyping: { flex: 0, minHeight: 76 },
  arrow: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' },
  arrowOff: { borderColor: colors.line },
  check: { backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' },
  undo: { backgroundColor: 'transparent', borderWidth: 3, borderColor: colors.sage },
  pressed: { opacity: 0.6 },
});
