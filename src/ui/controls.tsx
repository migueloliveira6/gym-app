import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { colors, spacing, touchTarget } from './theme';

/*
 * Every control is at least 48 dp tall to the touch. The ones drawn smaller (chips) put the
 * drawing inside a taller Pressable: react-native-web ignores hitSlop.
 */

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** `dark` is the main action on the sage half. */
  variant?: 'primary' | 'secondary' | 'danger' | 'dark';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Spoken name, when the visible label alone is ambiguous ("Editar Push"). */
  accessibilityLabel?: string;
};

const BUTTON_TEXT = { primary: colors.ink, secondary: colors.sage, danger: colors.danger, dark: colors.text };

export function Button({ label, onPress, variant = 'primary', icon, disabled, style, accessibilityLabel }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles[variant], (pressed || disabled) && styles.dimmed, style]}
    >
      {icon && <Icon name={icon} size={20} color={BUTTON_TEXT[variant]} strokeWidth={2.2} />}
      <Text weight={700} color={BUTTON_TEXT[variant]} style={styles.centred}>
        {label}
      </Text>
    </Pressable>
  );
}

/** An action that is only text (and maybe an icon). */
export function TextButton({
  label,
  onPress,
  icon,
  color = colors.sage,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  color?: string;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.dimmed]}
    >
      {icon && <Icon name={icon} size={18} color={color} />}
      <Text weight={700} color={color}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A square 48 dp button showing an icon, with a spoken label. */
export function IconButton({ label, icon, onPress, color = colors.textMuted, size = 22 }: { label: string; icon: IconName; onPress: () => void; color?: string; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.dimmed]}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** The old text-symbol button, for the screens not redesigned yet. */
export function SymbolButton({ label, symbol, onPress }: { label: string; symbol: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Text size={20} color={colors.textMuted}>
        {symbol}
      </Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.chipTarget}
    >
      <View style={[styles.chip, selected && styles.chipSelected]}>
        <Text size={15} weight={selected ? 700 : 500} color={selected ? colors.ink : colors.text}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Chips where at most one is selected; pressing the selected one clears it (unless required). */
export function ChipPicker({
  options,
  value,
  onChange,
  wrap = false,
  required = false,
}: {
  options: [string, string][];
  value: string | null;
  onChange: (value: string | null) => void;
  wrap?: boolean;
  required?: boolean;
}) {
  const chips = options.map(([key, label]) => (
    <Chip
      key={key}
      label={label}
      selected={value === key}
      onPress={() => onChange(value === key && !required ? null : key)}
    />
  ));
  if (wrap) return <View style={styles.wrap}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {chips}
    </ScrollView>
  );
}

/** Two or three options side by side, one always chosen (or none yet). */
export function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [string, string][];
  value: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <View accessibilityLabel={label} style={styles.segmented}>
      {options.map(([key, text]) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={text}
            accessibilityState={{ selected }}
            onPress={() => onChange(key)}
            style={styles.segmentTarget}
          >
            <View style={[styles.segment, selected && styles.segmentSelected]}>
              <Text size={15} weight={700} color={selected ? colors.ink : colors.text}>
                {text}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Label, then − value +. `name` makes the button labels unique on screen ("Mais séries: Supino"). */
export function Stepper({
  label,
  name,
  value,
  onChange,
  step = 1,
  min,
  max,
  format = String,
  hint,
  labelColor = colors.text,
}: {
  label: string;
  name: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min: number;
  max: number;
  format?: (value: number) => string;
  hint?: string;
  labelColor?: string;
}) {
  return (
    <View style={styles.stepper}>
      <View style={styles.stepperLabel}>
        <Text color={labelColor}>{label}</Text>
        {hint && (
          <Text size={14} color={colors.textMuted}>
            {hint}
          </Text>
        )}
      </View>
      <IconButton
        label={`Menos ${label.toLowerCase()}: ${name}`}
        icon="minus"
        color={colors.text}
        size={20}
        onPress={() => onChange(Math.max(min, value - step))}
      />
      <Text size={20} weight={700} tabular style={styles.stepperValue}>
        {format(value)}
      </Text>
      <IconButton
        label={`Mais ${label.toLowerCase()}: ${name}`}
        icon="plus"
        color={colors.text}
        size={20}
        onPress={() => onChange(Math.min(max, value + step))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchTarget,
    paddingHorizontal: 22,
    borderRadius: touchTarget / 2,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.sage },
  secondary: { borderWidth: 1.5, borderColor: colors.outline },
  danger: {},
  dark: { backgroundColor: colors.ink },
  dimmed: { opacity: 0.6 },
  centred: { textAlign: 'center' },
  textButton: { minHeight: touchTarget, minWidth: touchTarget, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  iconButton: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  chipTarget: { minHeight: touchTarget, justifyContent: 'center' },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: colors.outline, justifyContent: 'center' },
  chipSelected: { backgroundColor: colors.sage, borderColor: colors.sage },
  row: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm },
  segmented: { flexDirection: 'row', borderRadius: touchTarget / 2, backgroundColor: colors.card },
  segmentTarget: { height: touchTarget, padding: 2 },
  segment: { flex: 1, paddingHorizontal: spacing.md, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: colors.sage },
  stepper: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center' },
  stepperLabel: { flex: 1 },
  stepperValue: { minWidth: 56, textAlign: 'center' },
});
