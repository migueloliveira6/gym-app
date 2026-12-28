import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { NutritionPlan } from '@/domain/coach/types';
import { formatVolume } from '@/domain/format';

import { Text } from '../Text';
import { colors } from '../theme';
import { Fold } from './Fold';
import { Notes } from './Notes';

const WHY = 'why';

/** The meals of the day, each with its options, and where the targets come from. One card open at a time. */
export function NutritionPart({ nutrition: { why, meals, notes } }: { nutrition: NutritionPlan }) {
  const [open, setOpen] = useState<string | null>(meals[0]?.name ?? null);
  const toggle = (key: string) => () => setOpen(open === key ? null : key);
  return (
    <>
      <Notes notes={notes} />
      <View style={styles.list}>
        {meals.map(({ name, options }) => (
          <Fold key={name} title={name} summary={`cerca de ${formatVolume(options[0].kcal)} kcal, ${options[0].proteinG} g de proteína`} open={open === name} onToggle={toggle(name)}>
            {options.map((option, i) => (
              <View key={i} style={styles.option}>
                <Text size={14} weight={700} color={colors.sage}>
                  {i === 0 ? 'Uma opção' : 'Ou'}
                </Text>
                {option.items.map((item) => (
                  <View key={item.name} style={styles.item}>
                    <Text style={styles.grow}>{item.name}</Text>
                    <Text weight={700} tabular>
                      {`${item.grams} g`}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </Fold>
        ))}
        {why.length > 0 && (
          <Fold title="Porquê estes números" summary="Calorias, proteína, gordura e hidratos" open={open === WHY} onToggle={toggle(WHY)}>
            <View style={styles.why}>
              {why.map((line) => (
                <Text key={line} size={15}>
                  {line}
                </Text>
              ))}
              {meals.length > 0 && (
                <Text size={15}>
                  Refeições: cada uma tem uma fonte de proteína, uma de hidratos, gordura e fruta ou legumes. As duas opções somam o mesmo, por isso podes trocá-las à vontade.
                </Text>
              )}
            </View>
          </Fold>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  option: { paddingVertical: 10, gap: 4, borderTopWidth: 1, borderTopColor: colors.fill },
  item: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
  why: { gap: 10, paddingBottom: 6 },
});
