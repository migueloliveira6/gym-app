import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { formatKg } from '@/domain/format';
import { computeRanks, type RankedLift } from '@/domain/rankView';
import { LEVEL_NAMES, MAX_LEVEL, type LevelInfo } from '@/domain/ranks';
import { Button, IconButton } from '@/ui/controls';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { RankPentagon } from '@/ui/RankPentagon';
import { Text } from '@/ui/Text';
import { colors, levelColors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

const MISSING = {
  missing_bodyweight: 'Regista o teu peso corporal para veres os ranks.',
  missing_sex: 'Escolhe a tabela dos ranks (homens ou mulheres) nas definições.',
};

/** Overall rank and the five lifts. Never computed with bodyweight or table missing. */
export default function RanksScreen() {
  const db = useDb();
  const view = useFocusData(useCallback(() => computeRanks(db), [db]));
  const openSettings = () => router.push('/settings');
  const bar = (
    <TopBar title="Ranks" actions={<IconButton label="Definições" icon="gear" color={colors.ink} onPress={openSettings} />} />
  );

  if (view?.status !== 'ok') {
    return (
      <HalvesScroll
        tab
        bar={bar}
        top={
          <Text size={32} weight={800} color={colors.ink} style={styles.missing}>
            {view ? MISSING[view.status] : ' '}
          </Text>
        }
      >
        {view && <Button label="Abrir definições" onPress={openSettings} />}
      </HalvesScroll>
    );
  }

  const { overall, lifts } = view;
  return (
    <HalvesScroll
      tab
      bar={bar}
      top={
        <>
          <View accessible accessibilityLabel={`Rank geral: ${overall.name}`} style={styles.overall}>
            <Text size={52} weight={800} color={colors.ink}>
              {overall.name}
            </Text>
            <Text weight={600} color={colors.ink} tabular>
              {progressText(overall)}
            </Text>
          </View>
          <RankPentagon lifts={lifts} />
        </>
      }
    >
      {lifts.every((l) => l.e1rm === null) && (
        <View style={styles.hint}>
          <Text>
            Ainda não tens séries que contem para os ranks. Contam as séries concluídas de 1 a 12 reps de supino,
            agachamento, peso morto, press militar e remada com barra.
          </Text>
          <Button label="Começar treino" onPress={() => router.navigate('/')} />
        </View>
      )}
      {lifts.map((lift, i) => (
        <LiftRow key={lift.key} lift={lift} first={i === 0} />
      ))}
      <Text size={14} color={colors.textMuted} style={styles.note}>
        Tabela aproximada, com valores iniciais inspirados nas tabelas de força mais comuns. Os limiares afinam-se em
        src/domain/standards.ts.
      </Text>
    </HalvesScroll>
  );
}

function progressText(level: LevelInfo) {
  if (level.level === MAX_LEVEL) return 'Nível máximo';
  return `${Math.floor(level.progress * 100)}% até ${LEVEL_NAMES[level.level + 1]}`;
}

function LiftRow({ lift, first }: { lift: RankedLift; first: boolean }) {
  const next = LEVEL_NAMES[Math.min(MAX_LEVEL, lift.level.level + 1)];
  let mark: string;
  let target: string;
  if (lift.e1rm === null) {
    mark = 'Sem séries de 1 a 12 reps';
    target = `${LEVEL_NAMES[1]} a partir de ${formatKg(lift.nextTargetKg ?? 0)} kg`;
  } else {
    mark = `1RM ${formatKg(lift.e1rm)} kg`;
    target =
      lift.nextTargetKg === null
        ? 'Nível máximo'
        : `faltam ${formatKg(Math.max(0, Math.round((lift.nextTargetKg - lift.e1rm) * 10) / 10))} kg para ${next}`;
  }
  return (
    <View style={[styles.row, !first && styles.line]} accessible accessibilityLabel={`${lift.name}: ${lift.level.name}`}>
      <View style={styles.rowLine}>
        <Text size={17} weight={700}>
          {lift.name}
        </Text>
        <Text weight={700} color={levelColors[lift.level.level]}>
          {lift.level.name}
        </Text>
      </View>
      <View style={styles.rowLine}>
        <Text size={14} color={colors.textMuted} tabular>
          {mark}
        </Text>
        <Text size={14} color={colors.textMuted} tabular style={styles.target}>
          {target}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { marginTop: 6 },
  overall: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  hint: { gap: 16, alignItems: 'flex-start', paddingBottom: 20 },
  row: { minHeight: 62, paddingVertical: 8, justifyContent: 'center' },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  target: { flexShrink: 1, textAlign: 'right' },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  note: { marginTop: 16 },
});
