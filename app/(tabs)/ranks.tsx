import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { computeRanks } from '@/domain/rankView';
import { MAX_STEP, STEP_NAMES, type StepInfo } from '@/domain/ranks';
import { Button, IconButton } from '@/ui/controls';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { RankRow, RANKS_MISSING } from '@/ui/Rank';
import { RankPentagon } from '@/ui/RankPentagon';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

/** Overall rank, the five lifts it comes from, and every other exercise done with weight. Never computed with bodyweight or table missing. */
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
            {view ? RANKS_MISSING[view.status] : ' '}
          </Text>
        }
      >
        {view && <Button label="Abrir definições" onPress={openSettings} />}
      </HalvesScroll>
    );
  }

  const { overall, lifts, exercises } = view;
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
      {exercises.length === 0 && lifts.every((l) => l.e1rm === null) && (
        <View style={styles.hint}>
          <Text>
            Ainda não tens séries que contem para os ranks. Contam as séries concluídas de 1 a 12 reps, em qualquer
            exercício com peso.
          </Text>
          <Button label="Começar treino" onPress={() => router.navigate('/')} />
        </View>
      )}
      {lifts.map((lift, i) => (
        <RankRow key={lift.key} rank={lift} first={i === 0} />
      ))}
      {exercises.length > 0 && (
        <>
          <Text size={20} weight={700} accessibilityRole="header" style={styles.others}>
            Outros exercícios
          </Text>
          {exercises.map((rank, i) => (
            <RankRow
              key={rank.key}
              rank={rank}
              first={i === 0}
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: rank.key } })}
            />
          ))}
        </>
      )}
      <Text size={14} color={colors.textMuted} style={styles.note}>
        O rank geral é a média dos cinco primeiros. Com halteres, conta o peso de um só.
        {'\n\n'}
        Tabela aproximada, com valores iniciais inspirados nas tabelas de força mais comuns. Os limiares afinam-se em
        src/domain/standards.ts e, para os outros exercícios, em src/domain/exerciseStandards.ts.
      </Text>
    </HalvesScroll>
  );
}

function progressText({ step, progress }: StepInfo) {
  if (step === MAX_STEP) return 'Nível máximo';
  return `${Math.floor(progress * 100)}% até ${STEP_NAMES[step + 1]}`;
}

const styles = StyleSheet.create({
  missing: { marginTop: 6 },
  overall: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  hint: { gap: 16, alignItems: 'flex-start', paddingBottom: 20 },
  others: { marginTop: 24, marginBottom: 4 },
  note: { marginTop: 16 },
});
