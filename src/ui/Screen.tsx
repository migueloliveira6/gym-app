import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDockSpace } from './Dock';
import { ResumePill } from './ResumePill';
import { colors, spacing } from './theme';

/** A tab screen: big title (with an optional action on its right) and the content below. */
export function Screen({ title, action, children, tab = false }: { title: string; action?: ReactNode; children?: ReactNode; tab?: boolean }) {
  const space = useDockSpace();
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={[styles.body, tab && { paddingBottom: space }]}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {action}
        </View>
        {children}
      </View>
      {tab && <ResumePill />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, padding: spacing.md, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { flex: 1, color: colors.text, fontSize: 28, fontWeight: '700' },
});
