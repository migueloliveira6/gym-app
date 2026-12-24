import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { fontFamily } from './fonts';
import { colors } from './theme';

/** A name written big on the sage half: a routine's, a new exercise's. */
export function NameInput(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.sageHint} maxFontSizeMultiplier={1.2} {...props} style={styles.input} />;
}

const styles = StyleSheet.create({
  input: {
    minHeight: 56,
    marginTop: 6,
    paddingHorizontal: 0,
    paddingVertical: 4,
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
    color: colors.ink,
    fontFamily: fontFamily[800],
    fontSize: 34,
    letterSpacing: -0.9,
  },
});
