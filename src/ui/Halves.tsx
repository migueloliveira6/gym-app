import type { ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, ScrollView, StyleSheet, View, type FlatListProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './controls';
import { useDockSpace } from './Dock';
import { goBack } from './goBack';
import { ResumePill } from './ResumePill';
import { Text } from './Text';
import { colors, gutter, maxWidth, touchTarget } from './theme';

/** The content column: side margins, and centred on wide windows. */
export function Column({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.column, style]}>{children}</View>;
}

/** The line at the top of every screen: where you are, and what you can do with all of it. */
export function TopBar({
  title,
  note,
  back = false,
  backLabel = 'Voltar',
  onBack = () => goBack(),
  actions,
}: {
  title: string;
  /** Right after the title, e.g. the workout's time. */
  note?: ReactNode;
  back?: boolean;
  backLabel?: string;
  onBack?: () => void;
  actions?: ReactNode;
}) {
  return (
    <View style={styles.bar}>
      {back && (
        <View style={styles.back}>
          <IconButton label={backLabel} icon="left" color={colors.ink} onPress={onBack} />
        </View>
      )}
      <Text size={17} weight={700} color={colors.ink} numberOfLines={1} accessibilityRole="header" style={styles.barTitle}>
        {title}
      </Text>
      {note}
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
      <View style={[styles.sheet, { paddingBottom: bottom + 8 }]}>
        <Column>{children}</Column>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Room at the end of what scrolls: for the dock in a tab, for the system bar in the other screens. */
function useEndSpace(tab: boolean): number {
  const { bottom } = useSafeAreaInsets();
  const dock = useDockSpace();
  return tab ? dock : bottom + 24;
}

type HalvesScrollProps = {
  bar: ReactNode;
  top: ReactNode;
  children: ReactNode;
  tab?: boolean;
  /** Pinned under what scrolls. */
  footer?: ReactNode;
};

/** Two halves that scroll together. In a `tab`, leaves room for the dock and offers "Retomar". */
export function HalvesScroll({ bar, top, children, tab = false, footer }: HalvesScrollProps) {
  const space = useEndSpace(tab);
  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <Head>{bar}</Head>
      <View style={styles.fill}>
        <View style={styles.behind} />
        <ScrollView contentContainerStyle={[styles.grow, styles.sage]} keyboardShouldPersistTaps="handled">
          <Column style={styles.top}>{top}</Column>
          <View style={[styles.sheet, styles.grow, { paddingBottom: footer ? 8 : space }]}>
            <Column>{children}</Column>
          </View>
        </ScrollView>
      </View>
      {footer && <Column style={{ paddingTop: 12, paddingBottom: space }}>{footer}</Column>}
      {tab && <ResumePill />}
    </KeyboardAvoidingView>
  );
}

type HalvesListProps<T> = {
  bar: ReactNode;
  top: ReactNode;
  tab?: boolean;
  /** Shown instead of the items when there are none. */
  empty?: ReactNode;
  /** Pinned under the list, above the dock. */
  footer?: ReactNode;
  renderItem: (item: T, index: number) => ReactNode;
} & Pick<FlatListProps<T>, 'data' | 'keyExtractor' | 'onEndReached' | 'extraData'>;

/** Two halves where the bottom one is a long list; the top one scrolls away with it. */
export function HalvesList<T>({ bar, top, tab = false, empty, footer, renderItem, ...list }: HalvesListProps<T>) {
  const space = useEndSpace(tab);
  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <Head>{bar}</Head>
      <View style={styles.fill}>
        <View style={styles.behind} />
        <FlatList
          keyboardShouldPersistTaps="handled"
          {...list}
          renderItem={({ item, index }) => <Column>{renderItem(item, index)}</Column>}
          ListEmptyComponent={empty ? <Column>{empty}</Column> : undefined}
          ListHeaderComponent={
            <View style={styles.sage}>
              <Column style={styles.top}>{top}</Column>
              <View style={styles.cap} />
            </View>
          }
          contentContainerStyle={[styles.grow, styles.inkBack, { paddingBottom: footer ? 0 : space }]}
        />
      </View>
      {footer && <Column style={{ paddingTop: 12, paddingBottom: space }}>{footer}</Column>}
      {tab && <ResumePill />}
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
  bar: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 6 },
  back: { marginLeft: -14, marginRight: -6 },
  barTitle: { flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto', marginRight: -12 },
});
