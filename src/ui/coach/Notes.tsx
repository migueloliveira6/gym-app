import { StyleSheet, View } from 'react-native';

import { Text } from '../Text';
import { colors } from '../theme';

/** What the coach has to say about the whole plan: what was cut, what to watch. */
export function Notes({ notes }: { notes: string[] }) {
  if (!notes.length) return null;
  return (
    <View style={styles.notes}>
      {notes.map((note) => (
        <Text key={note} size={15} color={colors.textMuted}>
          {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ notes: { gap: 8, marginBottom: 16 } });
