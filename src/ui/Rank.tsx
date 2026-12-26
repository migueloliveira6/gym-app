import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatKg } from '@/domain/format';
import { LEVEL_NAMES, MAX_STEP, STEP_NAMES } from '@/domain/ranks';
import type { Rank, RanksMissing } from '@/domain/rankView';

import { TextButton } from './controls';
import { Text } from './Text';
import { colors, levelColors } from './theme';

export const RANKS_MISSING: Record<RanksMissing['status'], string> = {
  missing_bodyweight: 'Regista o teu peso corporal para veres os ranks.',
  missing_sex: 'Escolhe a tabela dos ranks (homens ou mulheres) nas definições.',
};

const missingKg = (rank: Rank, targetKg: number) => `${formatKg(Math.max(0, Math.round((targetKg - (rank.e1rm ?? 0)) * 10) / 10))} kg`;

/** "faltam 5 kg para Prata III", or where the ranks start for an exercise never done. */
function nextText(rank: Rank): string {
  if (rank.nextTargetKg === null) return 'Nível máximo';
  if (rank.e1rm === null) return `${STEP_NAMES[1]} a partir de ${formatKg(rank.nextTargetKg)} kg`;
  return `faltam ${missingKg(rank, rank.nextTargetKg)} para ${STEP_NAMES[rank.level.step + 1]}`;
}

/** An exercise with its rank, in a list. `note` takes the place of its best mark. */
export function RankRow({ rank, note, first, onPress }: { rank: Rank; note?: string; first: boolean; onPress?: () => void }) {
  const mark = rank.e1rm === null ? 'Sem séries de 1 a 12 reps' : `1RM ${formatKg(rank.e1rm)} kg`;
  return (
    <Pressable
      accessible
      accessibilityRole={onPress && 'button'}
      accessibilityLabel={[`${rank.name}: ${rank.level.name}`, note].filter(Boolean).join('. ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.line, pressed && styles.pressed]}
    >
      <View style={styles.rowLine}>
        <Text size={17} weight={700} numberOfLines={2} style={styles.name}>
          {rank.name}
        </Text>
        <Text weight={700} color={levelColors[rank.level.level]}>
          {rank.level.name}
        </Text>
      </View>
      <View style={styles.rowLine}>
        <Text size={14} color={note ? colors.sage : colors.textMuted} weight={note ? 700 : 500} tabular>
          {note ?? mark}
        </Text>
        <Text size={14} color={colors.textMuted} tabular style={styles.next}>
          {nextText(rank)}
        </Text>
      </View>
    </Pressable>
  );
}

/** The rank of one exercise on its page: where it is, and what the next steps ask for. */
export function RankCard({ result, lift, oneOfTwo }: {
  result: RanksMissing | { status: 'ok'; rank: Rank };
  /** The exercise counts for one of the five lifts: say which. */
  lift: boolean;
  /** Done with a dumbbell or kettlebell in each hand. */
  oneOfTwo: string | null;
}) {
  if (result.status !== 'ok') {
    return (
      <View style={styles.card}>
        <Text color={colors.textMuted}>{RANKS_MISSING[result.status]}</Text>
        <View style={styles.settings}>
          <TextButton label="Abrir definições" onPress={() => router.push('/settings')} />
        </View>
      </View>
    );
  }

  const { rank } = result;
  const { level } = rank;
  const title = lift ? `Rank de ${rank.name}` : 'Rank';
  const color = levelColors[level.level];
  return (
    <View style={styles.card}>
      <View accessible accessibilityLabel={`${title}: ${level.name}`}>
        <Text size={14} color={colors.textMuted}>
          {title}
        </Text>
        <Text size={28} weight={800} color={color}>
          {level.name}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(level.progress * 100)}%`, backgroundColor: color }]} />
      </View>
      <Text size={14} color={colors.textMuted} tabular>
        {targetsText(rank)}
      </Text>
      {oneOfTwo && (
        <Text size={14} color={colors.textMuted}>
          {oneOfTwo}
        </Text>
      )}
    </View>
  );
}

/** "Faltam 13,4 kg de 1RM para Ouro II e 40 kg para Platina." */
function targetsText(rank: Rank): string {
  const { step, level } = rank.level;
  if (rank.nextTargetKg === null || rank.nextLevelKg === null) return 'Nível máximo.';
  if (rank.e1rm === null) return `${STEP_NAMES[1]} a partir de ${formatKg(rank.nextTargetKg)} kg de 1RM.`;
  const next = `Faltam ${missingKg(rank, rank.nextTargetKg)} de 1RM para ${STEP_NAMES[step + 1]}`;
  const lastDivision = step === 0 || step + 1 === MAX_STEP || STEP_NAMES[step + 1] === `${LEVEL_NAMES[level + 1]} I`;
  return lastDivision ? `${next}.` : `${next} e ${missingKg(rank, rank.nextLevelKg)} para ${LEVEL_NAMES[level + 1]}.`;
}

const styles = StyleSheet.create({
  row: { minHeight: 62, paddingVertical: 8, justifyContent: 'center' },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  name: { flex: 1 },
  next: { flexShrink: 1, textAlign: 'right' },
  pressed: { opacity: 0.6 },
  card: { borderRadius: 20, backgroundColor: colors.card, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  settings: { flexDirection: 'row' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
