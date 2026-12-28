import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '../Text';
import { colors } from '../theme';

/** A card in two lines that opens to show what is inside. */
export function Fold({ title, summary, open, onToggle, children }: { title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <View style={[styles.card, open && styles.open]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${summary}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Text size={18} weight={700}>
          {title}
        </Text>
        <Text size={14} color={open ? colors.activeMuted : colors.textMuted}>
          {summary}
        </Text>
      </Pressable>
      {open && children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, backgroundColor: colors.card, paddingHorizontal: 18 },
  open: { backgroundColor: colors.active, paddingBottom: 10 },
  head: { minHeight: 66, paddingVertical: 10, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
