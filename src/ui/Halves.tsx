import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, ScrollView, StyleSheet, View, type FlatListProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './controls';
import { Text } from './Text';
import { colors, gutter, maxWidth, touchTarget } from './theme';

/** The content column: side margins, and centred on wide windows. */
export function Column({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.column, style]}>{children}</View>;
}

/** The line at the top of every screen: where you are, and what you can do with all of it. */
export function TopBar({
  title,
  back = false,
  onBack = () => (router.canGoBack() ? router.back() : router.replace('/')),
  actions,
}: {
  title: ReactNode;
  back?: boolean;
  onBack?: () => void;
  actions?: ReactNode;
}) {
  return (
    <View style={styles.bar}>
      {back && (
        <View style={styles.back}>
          <IconButton label="Voltar" icon="left" color={colors.ink} onPress={onBack} />
        </View>
      )}
      <Text size={17} weight={700} color={colors.ink} numberOfLines={1} accessibilityRole="header" style={styles.barTitle}>
        {title}
      </Text>
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

/** The sage strip with the bar; it stays put while the rest scrolls under it. */
function Head({ children }: { children: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.sage, { paddingTop: top + 4 }]}>
      <Column>{children}</Column>
    </View>
  );
}

/** Two fixed halves: `top` takes the room the sheet leaves. For the workout, where nothing scrolls away. */
export function Halves({ bar, top, children }: { bar: ReactNode; top: ReactNode; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={[styles.screen, styles.sage]} behavior="padding">
      <Head>{bar}</Head>
      <Column style={styles.fill}>{top}</Column>
      <View style={[styles.sheet, { paddingBottom: bottom }]}>
        <Column>{children}</Column>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Two halves that scroll together. `space` is the room left free at the end (see useDockSpace). */
export function HalvesScroll({ bar, top, children, space = 0 }: { bar: ReactNode; top: ReactNode; children: ReactNode; space?: number }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <Head>{bar}</Head>
      <View style={styles.fill}>
        <View style={styles.behind} />
        <ScrollView contentContainerStyle={[styles.grow, styles.sage]} keyboardShouldPersistTaps="handled">
          <Column style={styles.top}>{top}</Column>
          <View style={[styles.sheet, styles.grow, { paddingBottom: Math.max(space, bottom + 24) }]}>
            <Column>{children}</Column>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Two halves where the bottom one is a long list; the top one scrolls away with it. */
export function HalvesList<T>({
  bar,
  top,
  space = 0,
  footer,
  ...list
}: { bar: ReactNode; top: ReactNode; space?: number; /** Pinned under the list. */ footer?: ReactNode } & Omit<
  FlatListProps<T>,
  'ListHeaderComponent' | 'contentContainerStyle' | 'style'
>) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <Head>{bar}</Head>
      <View style={styles.fill}>
        <View style={styles.behind} />
        <FlatList
          keyboardShouldPersistTaps="handled"
          {...list}
          ListHeaderComponent={
            <View style={styles.sage}>
              <Column style={styles.top}>{top}</Column>
              <View style={styles.cap} />
            </View>
          }
          contentContainerStyle={[styles.grow, styles.inkBack, { paddingBottom: Math.max(space, bottom + 24) }]}
        />
      </View>
      {footer}
    </KeyboardAvoidingView>
  );
}

const RADIUS = 30;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  sage: { backgroundColor: colors.sage },
  inkBack: { backgroundColor: colors.ink },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  column: { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter },
  // What shows when a scroll is pulled past its top: more sage, not ink.
  behind: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%', backgroundColor: colors.sage },
  top: { paddingBottom: 24 },
  sheet: { backgroundColor: colors.ink, borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, paddingTop: 20 },
  cap: { height: RADIUS, backgroundColor: colors.ink, borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS },
  bar: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center' },
  back: { marginLeft: -14 },
  barTitle: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', marginRight: -12 },
});
