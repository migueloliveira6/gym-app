import { router } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listCoachPlans } from '@/db/repos/coachPlans';
import { formatLisbonDate } from '@/domain/dates';
import { formatVolume } from '@/domain/format';
import { goalLabel } from '@/ui/coach/labels';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

/** The coach's plans before the one being followed. */
export default function PlansScreen() {
  const db = useDb();
  const plans = useFocusData(useCallback(() => listCoachPlans(db), [db]))?.slice(1);
  return (
    <HalvesScroll
      bar={<TopBar back title="Treinador" />}
      top={
        <Text size={33} weight={800} color={colors.ink} style={styles.title}>
          Planos anteriores
        </Text>
      }
    >
      {plans?.length === 0 && <Text color={colors.textMuted}>Ainda não há planos anteriores. Aparecem aqui quando fazes um novo.</Text>}
      {plans?.map(({ id, createdAt, inputs, targets }, i) => {
        const date = formatLisbonDate(createdAt);
        const summary = [goalLabel(inputs.goal), `${inputs.days} dias`, targets && `${formatVolume(targets.kcal)} kcal`].filter(Boolean).join(', ');
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${date}, ${summary}`}
            onPress={() => router.push({ pathname: '/coach/[id]', params: { id } })}
            style={({ pressed }) => [styles.row, i > 0 && styles.line, pressed && styles.pressed]}
          >
            <View style={styles.text}>
              <Text weight={700}>{date}</Text>
              <Text size={14} color={colors.textMuted}>
                {summary}
              </Text>
            </View>
            <Icon name="right" size={18} color={colors.textMuted} />
          </Pressable>
        );
      })}
    </HalvesScroll>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 6 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1 },
  pressed: { opacity: 0.6 },
});
