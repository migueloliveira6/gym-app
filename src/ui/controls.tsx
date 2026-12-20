import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, spacing, tabularNums, touchTarget } from './theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Spoken name, when the visible label alone is ambiguous ("Editar Push"). */
  accessibilityLabel?: string;
};

export function Button({ label, onPress, variant = 'primary', disabled, style, accessibilityLabel }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'danger' && styles.danger,
        (pressed || disabled) && styles.dimmed,
        style,
      ]}
    >
      <Text style={[styles.buttonText, variant === 'primary' && styles.primaryText]}>{label}</Text>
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
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

/** A row of chips where at most one is selected; pressing the selected one clears it (unless required). */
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

/** − value + control. `name` makes the button labels unique on screen ("Mais séries: Supino"). */
export function Stepper({
  label,
  name,
  value,
  onChange,
  step = 1,
  min,
  max,
  format = String,
}: {
  label: string;
  name: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min: number;
  max: number;
  format?: (value: number) => string;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Menos ${label.toLowerCase()}: ${name}`}
          onPress={() => onChange(Math.max(min, value - step))}
          style={styles.stepperButton}
        >
          <Text style={styles.stepperSign}>−</Text>
        </Pressable>
        <Text style={[styles.stepperValue, tabularNums]}>{format(value)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mais ${label.toLowerCase()}: ${name}`}
          onPress={() => onChange(Math.min(max, value + step))}
          style={styles.stepperButton}
        >
          <Text style={styles.stepperSign}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: colors.textMuted, fontSize: 20 },
  stepper: { flex: 1, alignItems: 'center', gap: spacing.xs },
  stepperLabel: { color: colors.textMuted, fontSize: 13 },
  stepperRow: { flexDirection: 'row', alignItems: 'center' },
  stepperButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperSign: { color: colors.text, fontSize: 22 },
  stepperValue: { color: colors.text, fontSize: 17, minWidth: 44, textAlign: 'center' },
  button: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.surfaceRaised },
  danger: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.danger },
  dimmed: { opacity: 0.6 },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  primaryText: { color: colors.background },
  chip: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: touchTarget / 2,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 15 },
  chipTextSelected: { color: colors.background, fontWeight: '600' },
  row: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

/** A square 48 dp button showing a symbol, with a spoken label. */
export function IconButton({ label, symbol, onPress }: { label: string; symbol: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Text style={styles.iconText}>{symbol}</Text>
    </Pressable>
  );
}
