import type { TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActiveWorkout } from '@/state/useActiveWorkout';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { colors, maxWidth } from './theme';
import { useKeyboardOpen } from './useKeyboardOpen';

const HEIGHT = 60;
const BOTTOM = 18;
const GAP = 8;
export const PILL_HEIGHT = 48;

/** How far from the bottom of the screen something sits to be right above the dock. */
export function useAboveDock(): number {
  return useSafeAreaInsets().bottom + BOTTOM + HEIGHT + GAP;
}

/** Room to leave at the end of a tab's content so the dock (and "Retomar") never covers it. */
export function useDockSpace(): number {
  const active = useActiveWorkout((s) => s.workout !== null);
  const aboveDock = useAboveDock();
  if (useKeyboardOpen()) return GAP; // both are hidden
  return aboveDock + (active ? PILL_HEIGHT + GAP : 0) + GAP;
}

/** The floating bar with the four tabs. Out of the way while the keyboard is open. */
export function Dock({ children, style: _style, ...props }: ViewProps) {
  const { bottom } = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  return (
    <View style={[styles.floor, { height: bottom + BOTTOM + HEIGHT }, typing && styles.hidden]}>
      <View style={[styles.behind, { height: bottom + BOTTOM + HEIGHT / 2 }]} />
      <View {...props} accessibilityRole="tablist" style={styles.dock}>
        {children}
      </View>
    </View>
  );
}

/** One tab: its icon, and its name while it is the current one. */
export function DockItem({ label, icon, isFocused, ...props }: Omit<TabTriggerSlotProps, 'ref'> & { label: string; icon: IconName }) {
  const color = isFocused ? colors.ink : colors.text;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={[styles.item, isFocused ? styles.itemSelected : styles.itemOther]}
    >
      <Icon name={icon} color={color} />
      {isFocused && (
        <Text size={15} weight={700} color={color}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  floor: { position: 'absolute', bottom: 0, left: 0, right: 0, pointerEvents: 'box-none' },
  // Lists scroll behind the dock, but nothing peeks out under it.
  behind: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: colors.ink },
  dock: {
    alignSelf: 'center',
    width: '88%',
    maxWidth: maxWidth - 48,
    height: HEIGHT,
    padding: 6,
    borderRadius: HEIGHT / 2,
    backgroundColor: colors.active,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  hidden: { display: 'none' },
  item: { height: 48, minWidth: 48, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  itemOther: { flex: 1 }, // share what the current one leaves: at 360 dp that is less than 64 each
  itemSelected: { paddingHorizontal: 18, backgroundColor: colors.sage },
});
