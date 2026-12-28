import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Answerable, Suggestion } from '@/domain/coach/adapt';
import { formatKg, formatVolume } from '@/domain/format';

import { Button } from '../controls';
import { Text } from '../Text';
import { colors } from '../theme';

function titleOf(s: Suggestion, names: Map<string, string>): string {
  switch (s.kind) {
    case 'weight':
      return `${names.get(s.exerciseId) ?? s.exerciseId}: de ${formatKg(s.fromKg)} para ${formatKg(s.toKg)} kg`;
    case 'calories':
      return `${s.delta > 0 ? 'Subir' : 'Descer'} para ${formatVolume(s.kcal)} kcal por dia`;
    case 'days':
      return `Passar para ${s.days} dias por semana`;
    case 'weigh_in':
      return 'Pesa-te esta semana';
  }
}

/** One thing the coach suggests, why, and the yes or no. Nothing changes before the answer. */
export function SuggestionCard({ suggestion, names, onAnswer }: { suggestion: Suggestion; names: Map<string, string>; onAnswer: (suggestion: Answerable, accepted: boolean) => void }) {
  const title = titleOf(suggestion, names);
  return (
    <View style={styles.card}>
      <Text size={18} weight={700}>
        {title}
      </Text>
      <Text size={15} color={colors.activeMuted}>
        {suggestion.why}
      </Text>
      <View style={styles.buttons}>
        {suggestion.kind === 'weigh_in' ? (
          <Button label="Registar peso" onPress={() => router.push('/settings')} style={styles.button} />
        ) : (
          <>
            <Button label="Aceitar" accessibilityLabel={`Aceitar: ${title}`} onPress={() => onAnswer(suggestion, true)} style={styles.button} />
            <Button label="Rejeitar" accessibilityLabel={`Rejeitar: ${title}`} variant="secondary" onPress={() => onAnswer(suggestion, false)} style={styles.button} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, backgroundColor: colors.active, padding: 18, gap: 6 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  button: { flexGrow: 1 },
});
