import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatKg } from '@/domain/format';
import { LEVEL_NAMES, MAX_STEP, STEP_NAMES, type StepInfo } from '@/domain/ranks';
import type { Rank, RanksMissing, WorkoutRanks } from '@/domain/rankView';

import { TextButton } from './controls';
import { Text } from './Text';
import { colors, levelColors } from './theme';

export const RANKS_MISSING: Record<RanksMissing['status'], string> = {
  missing_bodyweight: 'Regista o teu peso corporal para veres os ranks.',
  missing_sex: 'Escolhe a tabela dos ranks (homens ou mulheres) nas definições.',
};

/** "35% até Ouro II". */
export function progressText({ step, progress }: StepInfo): string {
  if (step === MAX_STEP) return 'Nível máximo';
  return `${Math.floor(progress * 100)}% até ${STEP_NAMES[step + 1]}`;
}

const missingKg = (rank: Rank, targetKg: number) => `${formatKg(Math.max(0, Math.round((targetKg - (rank.e1rm ?? 0)) * 10) / 10))} kg`;

const markText = (rank: Rank) => (rank.e1rm === null ? 'Sem séries de 1 a 12 reps' : `1RM ${formatKg(rank.e1rm)} kg`);

/** "faltam 5 kg para Prata III", or where the ranks start for an exercise never done. */
function nextText(rank: Rank): string {
  if (rank.nextTargetKg === null) return 'Nível máximo';
  if (rank.e1rm === null) return `${STEP_NAMES[1]} a partir de ${formatKg(rank.nextTargetKg)} kg`;
  return `faltam ${missingKg(rank, rank.nextTargetKg)} para ${STEP_NAMES[rank.level.step + 1]}`;
}

type RowProps = {
  name: string;
  level: StepInfo | null;
  /** Second line: on the left (`news` in the colour that stands out) and on the right. */
  left: string;
  news?: boolean;
  right?: string;
  says: string;
  first: boolean;
  onPress?: () => void;
};

function Row({ name, level, left, news = false, right, says, first, onPress }: RowProps) {
  return (
    <Pressable
      accessible
      accessibilityRole={onPress && 'button'}
      accessibilityLabel={says}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.line, pressed && styles.pressed]}
    >
      <View style={styles.rowLine}>
        <Text size={17} weight={700} numberOfLines={2} style={styles.name}>
          {name}
        </Text>
        {level && (
          <Text weight={700} color={levelColors[level.level]}>
            {level.name}
          </Text>
        )}
      </View>
      <View style={styles.rowLine}>
        <Text size={14} color={news ? colors.sage : colors.textMuted} weight={news ? 700 : 500} tabular>
          {left}
        </Text>
        {right && (
          <Text size={14} color={colors.textMuted} tabular style={styles.next}>
            {right}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** An exercise with its rank, in a list. */
export function RankRow({ rank, first, onPress }: { rank: Rank; first: boolean; onPress?: () => void }) {
  return (
    <Row
      name={rank.name}
      level={rank.level}
      left={markText(rank)}
      right={nextText(rank)}
      says={`${rank.name}: ${rank.level.name}`}
      first={first}
      onPress={onPress}
    />
  );
}

/** The rank of every exercise of the workout just finished, and the overall one. */
export function WorkoutRankList({ overall, exercises }: WorkoutRanks) {
  return (
    <View>
      {overall && (
        <Row name="Rank geral" level={overall} left={progressText(overall)} says={`Rank geral: ${overall.name}`} first />
      )}
      {exercises.map(({ exercise, rank, from }, i) => {
        const { name } = exercise;
        const first = i === 0 && !overall;
        if (!rank) {
          const why = exercise.equipment === 'body only' ? 'Peso corporal, não tem rank' : 'Não tem rank';
          return <Row key={exercise.id} name={name} level={null} left={why} says={`${name}: não tem rank`} first={first} />;
        }
        const up = from === null ? null : from === 0 ? 'Primeiro rank' : `Subiu de ${STEP_NAMES[from]}`;
        return (
          <Row
            key={exercise.id}
            name={name}
            level={rank.level}
            left={up ?? markText(rank)}
            news={up !== null}
            right={nextText(rank)}
            says={[`${name}: ${rank.level.name}`, up].filter(Boolean).join('. ')}
            first={first}
          />
        );
      })}
    </View>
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
