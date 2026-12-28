import { router } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import foods from '../../assets/foods.json';
import { useDb } from '@/db/DbContext';
import { coachFacts, createPlan, type CoachFacts } from '@/domain/coach/coach';
import type { CoachAnswers, Goal } from '@/domain/coach/types';
import { formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { showAlert } from '@/ui/alert';
import { ACTIVITIES, DISCLAIMER, EXPERIENCES, FOOD_GROUPS, GEARS, GOALS, PRIORITIES, RESTRICTIONS, ZONES } from '@/ui/coach/labels';
import { Button, Chip, ChipPicker, Stepper } from '@/ui/controls';
import { fontFamily } from '@/ui/fonts';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { colors, tabularNums } from '@/ui/theme';
import { useFocusData } from '@/ui/useFocusData';

const AGE = { min: 12, max: 99 };
const HEIGHT = { min: 120, max: 230 };
const MAX_PRIORITIES = 2;

/** The number typed, or null when it is not a whole one in the range. */
function wholeIn(text: string, { min, max }: { min: number; max: number }): number | null {
  const n = parseDecimal(text);
  return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** What is asked with a choice. Age, height and goal start empty; the rest starts from what the app knows. */
type Choices = Omit<CoachAnswers, 'age' | 'heightCm' | 'goal'> & { goal: Goal | null };

function firstChoices({ last, experience, workoutsPerWeek }: CoachFacts): Choices {
  if (last) {
    const { goal, days, minutes, gear, avoid, priorities, activity, meals, restrictions, excludedFoods } = last;
    return { goal, experience: last.experience, days, minutes, gear, avoid, priorities, activity, meals, restrictions, excludedFoods };
  }
  return {
    goal: null,
    experience: experience ?? 'beginner',
    days: workoutsPerWeek ? Math.min(6, Math.max(2, Math.round(workoutsPerWeek))) : 3,
    minutes: 60,
    gear: 'gym',
    avoid: [],
    priorities: [],
    activity: 'light',
    meals: 4,
    restrictions: [],
    excludedFoods: [],
  };
}

const toggled = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);

/** What the coach needs to know. Read again on focus, because the weight may have just been set in the settings. */
export default function QuestionsScreen() {
  const db = useDb();
  const facts = useFocusData(useCallback(() => coachFacts(db, new Date().toISOString()), [db]));
  return facts ? <Questions facts={facts} /> : <View style={styles.loading} />;
}

function Questions({ facts }: { facts: CoachFacts }) {
  const db = useDb();
  const [age, setAge] = useState(facts.last ? String(facts.last.age) : '');
  const [height, setHeight] = useState(facts.last ? String(facts.last.heightCm) : '');
  const [choices, setChoices] = useState(() => firstChoices(facts));
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const saving = useRef(false);

  const { sex, bodyweightKg } = facts;
  const ready = sex !== null && bodyweightKg !== null;
  const set = (patch: Partial<Choices>) => {
    setChoices((current) => ({ ...current, ...patch }));
    setError(null);
  };

  async function create() {
    if (saving.current) return;
    const years = wholeIn(age, AGE);
    const heightCm = wholeIn(height, HEIGHT);
    const { goal } = choices;
    if (years === null) return setError(`Escreve a tua idade, entre ${AGE.min} e ${AGE.max} anos.`);
    if (heightCm === null) return setError(`Escreve a tua altura em centímetros, entre ${HEIGHT.min} e ${HEIGHT.max}.`);
    if (goal === null) return setError('Escolhe um objetivo.');
    saving.current = true;
    try {
      await createPlan(db, { ...choices, goal, age: years, heightCm }, new Date().toISOString());
      router.dismissTo('/coach/current');
    } catch {
      showAlert('Não foi possível criar o plano', 'As tuas respostas continuam aqui. Tenta outra vez.');
    } finally {
      saving.current = false;
    }
  }

  const excluded = foods.filter((f) => choices.excludedFoods.includes(f.id)).map((f) => f.name);
  return (
    <>
      <HalvesScroll
        bar={<TopBar back title="Treinador" />}
        top={
          <View style={styles.top}>
            <Text size={33} weight={800} color={colors.ink}>
              Um plano feito para ti
            </Text>
            {ready ? <Known facts={facts} /> : <Missing facts={facts} />}
            <View style={styles.numbers}>
              <NumberField label="Idade" unit="anos" value={age} maxLength={2} onChange={(text) => (setAge(text), setError(null))} />
              <NumberField label="Altura" spoken="Altura (cm)" unit="cm" value={height} maxLength={4} onChange={(text) => (setHeight(text), setError(null))} />
            </View>
            <Text size={14} color={colors.sageMuted}>
              {DISCLAIMER}
            </Text>
          </View>
        }
        footer={
          <View style={styles.footer}>
            {error && (
              <Text size={15} weight={700} color={colors.danger} accessibilityLiveRegion="polite">
                {error}
              </Text>
            )}
            <Button label="Criar plano" disabled={!ready} onPress={create} />
          </View>
        }
      >
        <Question first title="Objetivo">
          <ChipPicker wrap required options={GOALS} value={choices.goal} onChange={(goal) => set({ goal: goal as Goal })} />
        </Question>
        <Question title="Há quanto tempo treinas" hint={!facts.last && facts.experience ? 'Sugerido pelos teus ranks.' : undefined}>
          <ChipPicker wrap required options={EXPERIENCES} value={choices.experience} onChange={(key) => set({ experience: key as Choices['experience'] })} />
        </Question>
        <View style={[styles.question, styles.steppers]}>
          <Stepper label="Dias por semana" name="Treinador" value={choices.days} min={2} max={6} onChange={(days) => set({ days })} />
          <Stepper label="Minutos por sessão" name="Treinador" value={choices.minutes} step={15} min={30} max={90} onChange={(minutes) => set({ minutes })} />
        </View>
        <Question title="Equipamento">
          <ChipPicker wrap required options={GEARS} value={choices.gear} onChange={(key) => set({ gear: key as Choices['gear'] })} />
        </Question>
        <Question title="Zonas a evitar por lesão">
          <View style={styles.chips}>
            <Chip label="Nenhuma" selected={choices.avoid.length === 0} onPress={() => set({ avoid: [] })} />
            {ZONES.map(([key, label]) => (
              <Chip key={key} label={label} selected={choices.avoid.includes(key)} onPress={() => set({ avoid: toggled(choices.avoid, key) })} />
            ))}
          </View>
        </Question>
        <Question title="Músculos a priorizar" hint="Até 2, se quiseres.">
          <View style={styles.chips}>
            {PRIORITIES.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                selected={choices.priorities.includes(key)}
                onPress={() => set({ priorities: toggled(choices.priorities, key).slice(-MAX_PRIORITIES) })}
              />
            ))}
          </View>
        </Question>
        <Question title="Fora do ginásio" hint="Sedentário é estar quase sempre sentado. Muito ativo é um trabalho físico.">
          <ChipPicker wrap required options={ACTIVITIES} value={choices.activity} onChange={(key) => set({ activity: key as Choices['activity'] })} />
        </Question>
        <Question title="Alimentação">
          <View style={styles.steppers}>
            <Stepper label="Refeições por dia" name="Treinador" value={choices.meals} min={3} max={5} onChange={(meals) => set({ meals })} />
          </View>
          <View style={styles.chips}>
            {RESTRICTIONS.map(([key, label]) => (
              <Chip key={key} label={label} selected={choices.restrictions.includes(key)} onPress={() => set({ restrictions: toggled(choices.restrictions, key) })} />
            ))}
          </View>
          <View style={styles.excluded}>
            <Text>Alimentos a excluir</Text>
            <Text size={14} color={colors.textMuted}>
              {excluded.join('; ') || 'Nenhum'}
            </Text>
          </View>
          <Button label="Escolher alimentos" variant="secondary" onPress={() => setPicking(true)} />
        </Question>
      </HalvesScroll>
      <Sheet visible={picking} onClose={() => setPicking(false)} footer={<Button label="Feito" onPress={() => setPicking(false)} style={styles.done} />}>
        {FOOD_GROUPS.map(([group, title]) => (
          <Question key={group} title={title}>
            <View style={styles.chips}>
              {foods
                .filter((f) => f.group === group)
                .map((f) => (
                  <Chip
                    key={f.id}
                    label={f.name}
                    selected={choices.excludedFoods.includes(f.id)}
                    onPress={() => set({ excludedFoods: toggled(choices.excludedFoods, f.id) })}
                  />
                ))}
            </View>
          </Question>
        ))}
      </Sheet>
    </>
  );
}

/** What the plan uses without asking. */
function Known({ facts: { sex, bodyweightKg, lifts, workoutsPerWeek } }: { facts: CoachFacts }) {
  const strength = lifts.filter((l) => l.e1rm !== null).map((l) => `${l.name} ${formatKg(l.e1rm!)} kg`);
  return (
    <Text size={15} color={colors.sageMuted}>
      {[
        `Já sei que pesas ${formatKg(bodyweightKg!)} kg e que usas a tabela ${sex === 'male' ? 'dos homens' : 'das mulheres'}.`,
        workoutsPerWeek > 0 && `Nas últimas 4 semanas fizeste ${formatKg(Math.round(workoutsPerWeek * 10) / 10)} treinos por semana.`,
        strength.length > 0 && `1RM estimado: ${strength.join(', ')}.`,
      ]
        .filter(Boolean)
        .join(' ')}
    </Text>
  );
}

function Missing({ facts: { sex, bodyweightKg } }: { facts: CoachFacts }) {
  const what = [bodyweightKg === null && 'o teu peso corporal', sex === null && 'a tabela dos ranks (homens ou mulheres)'].filter(Boolean).join(' e ');
  return (
    <View style={styles.missing}>
      <Text weight={700} color={colors.ink}>
        {`Falta ${what}. Sem isso não consigo fazer as contas.`}
      </Text>
      <Button label="Abrir definições" variant="dark" onPress={() => router.push('/settings')} />
    </View>
  );
}

function NumberField({ label, spoken = label, unit, value, maxLength, onChange }: { label: string; spoken?: string; unit: string; value: string; maxLength: number; onChange: (text: string) => void }) {
  return (
    <View style={styles.field}>
      <Text color={colors.sageMuted}>{label}</Text>
      <View style={styles.fieldLine}>
        <TextInput
          accessibilityLabel={spoken}
          value={value}
          onChangeText={onChange}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.sageHint}
          maxLength={maxLength}
          maxFontSizeMultiplier={1}
          style={[styles.input, tabularNums]}
        />
        <Text size={17} weight={600} color={colors.ink}>
          {unit}
        </Text>
      </View>
    </View>
  );
}

function Question({ title, hint, first, children }: { title: string; hint?: string; first?: boolean; children: ReactNode }) {
  return (
    <View style={!first && styles.question}>
      <Text size={18} weight={700} accessibilityRole="header">
        {title}
      </Text>
      {hint && (
        <Text size={14} color={colors.textMuted}>
          {hint}
        </Text>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.sage },
  top: { marginTop: 6, gap: 10 },
  missing: { gap: 10, alignItems: 'flex-start' },
  numbers: { flexDirection: 'row', gap: 28, marginBottom: 4 },
  field: { flex: 1 },
  fieldLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 58,
    padding: 0,
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
    color: colors.ink,
    fontFamily: fontFamily[800],
    fontSize: 44,
    letterSpacing: -1.1,
    includeFontPadding: false,
  },
  question: { marginTop: 22 },
  steppers: { marginRight: -13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  excluded: { marginTop: 10, marginBottom: 12 },
  footer: { gap: 10 },
  done: { marginTop: 10 },
});
