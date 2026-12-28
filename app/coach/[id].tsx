import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Db } from '@/db/Db';
import { useDb } from '@/db/DbContext';
import { deleteCoachPlan, listCoachPlans } from '@/db/repos/coachPlans';
import { listExercises } from '@/db/repos/exercises';
import { listRoutines } from '@/db/repos/routines';
import { answerSuggestion, createRoutines, varyExercises, weekSuggestions } from '@/domain/coach/coach';
import { formatLisbonDate } from '@/domain/dates';
import { formatVolume } from '@/domain/format';
import { showAlert } from '@/ui/alert';
import { DISCLAIMER, goalLabel } from '@/ui/coach/labels';
import { NutritionPart } from '@/ui/coach/NutritionPart';
import { SuggestionCard } from '@/ui/coach/SuggestionCard';
import { TrainingPart } from '@/ui/coach/TrainingPart';
import { Button, IconButton, Segmented } from '@/ui/controls';
import { goBack } from '@/ui/goBack';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { count } from '@/ui/labels';
import { Menu, type MenuItem } from '@/ui/Menu';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

const now = () => new Date().toISOString();

type Tab = 'week' | 'training' | 'nutrition';
const PLAN_TABS: [Tab, string][] = [
  ['training', 'Treino'],
  ['nutrition', 'Nutrição'],
];

/** The plan with this id, or the one being followed for "current". */
async function loadPlan(db: Db, id: string) {
  const [plans, exercises, routines] = await Promise.all([listCoachPlans(db), listExercises(db, { includeArchived: true }), listRoutines(db)]);
  const plan = plans.find((p) => p.id === id) ?? (id === 'current' ? plans[0] : undefined);
  if (!plan) return { plan: null };
  const current = plan === plans[0];
  return {
    plan,
    current,
    hasOlder: plans.length > 1,
    names: new Map(exercises.map((e) => [e.id, e.name])),
    suggestions: current ? await weekSuggestions(db, plan, now()) : [],
    hasRoutines: routines.some((r) => plan.training.routineIds.includes(r.id)),
  };
}

/** A plan of the coach. The one being followed can change; the older ones are only to read. */
export default function PlanScreen() {
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const { id } = params;
  const db = useDb();
  const [version, setVersion] = useState(0); // goes up to read the plan again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useFocusData(useCallback(() => loadPlan(db, id), [db, id, version]));
  const [menu, setMenu] = useState(false);
  const busy = useRef(false);

  if (!data) return <View style={styles.loading} />;
  if (!data.plan) return <Redirect href={id === 'current' ? '/coach/questions' : '/'} />;
  const { plan, current, hasOlder, names, suggestions, hasRoutines } = data;
  const { inputs, training, nutrition, targets } = plan;
  const tab: Tab = params.tab === 'week' && current ? 'week' : params.tab === 'nutrition' ? 'nutrition' : 'training';

  /** One change at a time: two quick taps are one. */
  async function change(write: () => Promise<unknown>) {
    if (busy.current) return;
    busy.current = true;
    try {
      await write();
      setVersion((v) => v + 1);
    } catch {
      showAlert('Não foi possível guardar', 'O plano ficou como estava. Tenta outra vez.');
    } finally {
      busy.current = false;
    }
  }

  function confirmRoutines() {
    showAlert(`Criar ${training.days.length} rotinas?`, 'Ficam no Início, uma por dia do plano. As rotinas que já tens não mudam.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Criar',
        style: 'default',
        onPress: () =>
          change(async () => {
            await createRoutines(db, plan);
            router.dismissTo('/');
          }),
      },
    ]);
  }

  function confirmDelete() {
    const next = current && hasOlder ? ' Passas a seguir o plano anterior.' : '';
    showAlert('Apagar plano?', `As rotinas criadas com ele e os teus treinos ficam.${next}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          await deleteCoachPlan(db, plan.id);
          goBack();
        },
      },
    ]);
  }

  const items: MenuItem[] = [{ label: 'Apagar plano', danger: true, onPress: confirmDelete }];
  if (current && hasOlder) items.unshift({ label: 'Planos anteriores', onPress: () => router.push('/coach/plans') });
  if (current) items.unshift({ label: 'Responder outra vez', hint: 'Faz um plano novo', onPress: () => router.push('/coach/questions') });

  const [title, subtitle] = {
    week: suggestions.length
      ? [count(suggestions.length, 'sugestão', 'sugestões'), 'Pelo que registaste. Nada muda sem tu aceitares.']
      : ['Nada a mudar', 'Continua a registar os treinos e o peso. As sugestões aparecem aqui.'],
    training: [`${inputs.days}\u00a0dias por semana, ${inputs.minutes}\u00a0min`, `Objetivo: ${goalLabel(inputs.goal).toLowerCase()}`],
    nutrition: targets
      ? [`${formatVolume(targets.kcal)} kcal por dia`, `${targets.proteinG} g de proteína, ${targets.carbsG} g de hidratos e ${targets.fatG} g de gordura`]
      : ['Sem plano de nutrição', `Objetivo: ${goalLabel(inputs.goal).toLowerCase()}`],
  }[tab];
  const offerRoutines = current && !hasRoutines && tab === 'training';
  return (
    <>
      <HalvesScroll
        bar={
          <TopBar
            back
            title={current ? 'Treinador' : `Plano de ${formatLisbonDate(plan.createdAt)}`}
            actions={<IconButton label="Mais opções" icon="more" color={colors.ink} onPress={() => setMenu(true)} />}
          />
        }
        top={
          <View style={styles.top}>
            <Text size={33} weight={800} color={colors.ink}>
              {title}
            </Text>
            <Text color={colors.sageMuted}>{subtitle}</Text>
            <Text size={14} color={colors.sageMuted}>
              {DISCLAIMER}
            </Text>
          </View>
        }
        footer={offerRoutines && <Button label="Criar rotinas" icon="plus" onPress={confirmRoutines} />}
      >
        <View style={styles.tabs}>
          <Segmented label="Parte do plano" options={current ? [...PLAN_TABS, ['week', 'Semana']] : PLAN_TABS} value={tab} onChange={(key) => router.setParams({ tab: key })} />
        </View>
        {tab === 'week' && (
          <View style={styles.week}>
            {suggestions.map((s) => (
              <SuggestionCard
                key={s.kind === 'weight' ? s.exerciseId : s.kind}
                suggestion={s}
                names={names}
                onAnswer={(suggestion, accepted) =>
                  change(async () => {
                    await answerSuggestion(db, plan, suggestion, accepted, now());
                    if (accepted && suggestion.kind === 'days') router.setParams({ tab: 'training' }); // it is a new plan
                  })
                }
              />
            ))}
          </View>
        )}
        {tab === 'training' && <TrainingPart key={`${plan.id}-${training.variant}`} training={training} names={names} />}
        {tab === 'nutrition' && <NutritionPart key={plan.id} nutrition={nutrition} />}
        {current && tab === 'training' && (
          <View style={styles.after}>
            {hasRoutines && (
              <Text size={15} color={colors.textMuted}>
                As rotinas deste plano estão no Início. Os pesos do Treinador aparecem no treino.
              </Text>
            )}
            <Button label="Variar exercícios" variant="secondary" onPress={() => change(() => varyExercises(db, plan, now()))} />
          </View>
        )}
      </HalvesScroll>
      <Menu visible={menu} onClose={() => setMenu(false)} sections={[{ items }]} />
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.sage },
  top: { marginTop: 6, gap: 6 },
  week: { gap: 8 },
  tabs: { alignItems: 'flex-start', marginBottom: 16 },
  after: { gap: 16, marginTop: 16 },
});
