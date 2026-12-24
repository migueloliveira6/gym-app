import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, maxWidth } from './theme';
import { useReduceMotion } from './useReduceMotion';

/** A panel over the bottom of the screen, within thumb reach. Tapping outside or going back closes it. */
export function Sheet({ visible, onClose, children, footer }: { visible: boolean; onClose: () => void; children: ReactNode; /** Always in view, under what scrolls. */ footer?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar o menu" onPress={onClose} style={styles.outside} />
        <View style={[styles.sheet, { marginBottom: bottom + 8 }]}>
          <ScrollView bounces={false}>{children}</ScrollView>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 8 },
  outside: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.shade },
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
});
