import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { colors, maxWidth } from './theme';
import { useReduceMotion } from './useReduceMotion';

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

/** Options that rise from the bottom of the screen, within thumb reach. */
export function Menu({ visible, onClose, sections }: { visible: boolean; onClose: () => void; sections: MenuSection[] }) {
  const { bottom } = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.screen}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar o menu" onPress={onClose} style={styles.outside} />
        <View style={[styles.sheet, { marginBottom: bottom + 8 }]}>
          <ScrollView bounces={false}>
            {sections.map((section, index) => (
              <View key={section.title ?? index} style={index > 0 && styles.section}>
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
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 8 },
  outside: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(1, 21, 2, 0.62)' },
  sheet: {
    width: '100%',
    maxWidth,
    maxHeight: '85%',
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  section: { borderTopWidth: 1, borderTopColor: colors.line },
  title: { paddingTop: 14, paddingBottom: 10 },
  item: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  label: { flex: 1 },
  pressed: { opacity: 0.6 },
});
