import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { formatKg } from '@/domain/format';
import { computeRanks, type RankedLift, type RanksView } from '@/domain/rankView';
import { LEVEL_NAMES, MAX_LEVEL, type LevelInfo } from '@/domain/ranks';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { SettingsButton } from '@/ui/SettingsButton';
import { colors, spacing, tabularNums } from '@/ui/theme';

const LEVEL_COLORS = ['#6B6B76', '#C2884E', '#B9C0CC', '#E8C547', '#7FD6D0', '#8EC5FF'];

/** Overall rank and the five lifts. Never computed with bodyweight or table missing. */
export default function RanksScreen() {
  const db = useDb();
  const [view, setView] = useState<RanksView | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      computeRanks(db).then((v) => current && setView(v));
      return () => {
        current = false;
      };
    }, [db]),
  );

  return (
    <Screen tab title="Ranks" action={<SettingsButton />}>
      {view?.status === 'missing_bodyweight' && (
        <Missing text="Regista o teu peso corporal para veres os ranks." />
      )}
      {view?.status === 'missing_sex' && (
        <Missing text="Escolhe a tabela dos ranks (homens ou mulheres) nas definições." />
      )}
      {view?.status === 'ok' && (
        <ScrollView contentContainerStyle={styles.content}>
          {view.lifts.every((l) => l.e1rm === null) && (
            <View style={styles.hint}>
              <Text style={styles.hintText}>
                Ainda não tens séries que contem para os ranks. Contam as séries concluídas de 1 a 12 reps de
                supino, agachamento, peso morto, press militar e remada com barra.
              </Text>
              <Button label="Começar treino" onPress={() => router.navigate('/')} />
            </View>
          )}
          <View style={styles.overall} accessible accessibilityLabel={`Rank geral: ${view.overall.name}`}>
            <Text style={styles.overallLabel}>Rank geral</Text>
            <Text style={[styles.overallName, { color: LEVEL_COLORS[view.overall.level] }]}>{view.overall.name}</Text>
            <Progress level={view.overall} />
            <Text style={styles.muted}>{progressText(view.overall)}</Text>
          </View>
          {view.lifts.map((lift) => (
            <LiftCard key={lift.key} lift={lift} />
          ))}
          <Text style={styles.note}>
            Tabela aproximada, com valores iniciais inspirados nas tabelas de força mais comuns. Os limiares afinam-se
            em src/domain/standards.ts.
          </Text>
        </ScrollView>
      )}
    </Screen>
  );
}

function Missing({ text }: { text: string }) {
  return (
    <View style={styles.missing}>
      <Text style={styles.missingText}>{text}</Text>
      <Button label="Abrir definições" onPress={() => router.push('/settings')} />
    </View>
  );
}

function progressText(level: LevelInfo) {
  if (level.level === MAX_LEVEL) return 'Nível máximo';
  return `${Math.floor(level.progress * 100)}% até ${LEVEL_NAMES[level.level + 1]}`;
}

function Progress({ level }: { level: LevelInfo }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${level.progress * 100}%`, backgroundColor: LEVEL_COLORS[Math.max(1, level.level)] }]} />
    </View>
  );
}

function LiftCard({ lift }: { lift: RankedLift }) {
  const next = LEVEL_NAMES[Math.min(MAX_LEVEL, lift.level.level + 1)];
  let detail: string;
  let target: string;
  if (lift.e1rm === null || lift.ratio === null) {
    detail = 'Ainda sem séries de 1 a 12 reps';
    target = `${LEVEL_NAMES[1]} a partir de ${formatKg(lift.nextTargetKg ?? 0)} kg`;
  } else {
    detail = `1RM ${formatKg(lift.e1rm)} kg · ${formatKg(Math.round(lift.ratio * 100) / 100)} × peso corporal`;
    target =
      lift.nextTargetKg === null
        ? 'Nível máximo'
        : `Faltam ${formatKg(Math.max(0, Math.round((lift.nextTargetKg - lift.e1rm) * 10) / 10))} kg para ${next}`;
  }
  return (
    <View style={styles.card} accessible accessibilityLabel={`${lift.name}: ${lift.level.name}`}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{lift.name}</Text>
        <Text style={[styles.cardLevel, { color: LEVEL_COLORS[lift.level.level] }]}>{lift.level.name}</Text>
      </View>
      <Progress level={lift.level} />
      <Text style={[styles.muted, tabularNums]}>{detail}</Text>
      <Text style={[styles.target, tabularNums]}>{target}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm, paddingBottom: spacing.xl },
  missing: { gap: spacing.md, marginTop: spacing.lg },
  missingText: { color: colors.text, fontSize: 17, textAlign: 'center' },
  overall: { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  overallLabel: { color: colors.textMuted, fontSize: 14 },
  overallName: { fontSize: 40, fontWeight: '800' },
  track: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  muted: { color: colors.textMuted, fontSize: 13 },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: spacing.xs },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  cardLevel: { fontSize: 16, fontWeight: '700' },
  target: { color: colors.text, fontSize: 14 },
  hint: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: spacing.sm },
  hintText: { color: colors.text, fontSize: 15 },
  note: { color: colors.textMuted, fontSize: 12, marginTop: spacing.sm },
});
