import { Pressable, StyleSheet, View } from 'react-native';

import { Sheet } from './Sheet';
import { Text } from './Text';
import { colors } from './theme';

export type MenuItem = {
  label: string;
  /** Said on the right, in a quieter tone. */
  hint?: string;
  danger?: boolean;
  /** Spoken name, when the label alone is ambiguous. */
  accessibilityLabel?: string;
  onPress: () => void;
};

export type MenuSection = { title?: string; items: MenuItem[] };

/** What the ⋯ buttons open: a list of things to do. */
export function Menu({ visible, onClose, sections }: { visible: boolean; onClose: () => void; sections: MenuSection[] }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {sections.map((section, index) => (
        <View key={section.title ?? index} style={index > 0 && styles.line}>
          {section.title && (
            <Text size={15} weight={600} color={colors.sage} style={styles.title}>
              {section.title}
            </Text>
          )}
          {section.items.map((item, i) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.accessibilityLabel ?? item.label}
              onPress={() => {
                onClose();
                item.onPress();
              }}
              style={({ pressed }) => [styles.item, (i > 0 || section.title !== undefined) && styles.line, pressed && styles.pressed]}
            >
              <Text size={17} weight={600} color={item.danger ? colors.danger : colors.text} style={styles.label}>
                {item.label}
              </Text>
              {item.hint && (
                <Text size={14} color={colors.textMuted}>
                  {item.hint}
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingTop: 14, paddingBottom: 10 },
  item: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  label: { flex: 1 },
  pressed: { opacity: 0.6 },
});
