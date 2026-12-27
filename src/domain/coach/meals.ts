/**
 * What each meal can be made of: ids of assets/foods.json, best first. The coach takes the first ones
 * that the answers allow, that are not in the day yet and that fit the meal's calories and protein.
 */
type Menu = { protein: string[]; carbs: string[]; fat: string[]; plants: string[] };

const LIGHT: Menu = {
  protein: ['iogurte-grego', 'ovo', 'queijo-cottage', 'fiambre-peru', 'whey', 'ricotta', 'mozarela', 'clara-ovo', 'tofu', 'proteina-soja', 'edamame', 'tempeh'],
  carbs: ['aveia', 'pao-integral', 'pao-centeio', 'banana', 'tortitas-arroz', 'pao-branco', 'pao-sem-gluten', 'tortilha-milho'],
  fat: ['amendoas', 'manteiga-amendoim', 'nozes', 'chia', 'abacate', 'caju', 'avelas', 'amendoins', 'sementes-abobora', 'tahini'],
  plants: ['mirtilos', 'maca', 'morangos', 'laranja', 'pera', 'kiwi', 'tangerina', 'pessego', 'ananas'],
};
const MAIN: Menu = {
  protein: [
    'frango', 'bacalhau', 'carne-picada', 'salmao', 'peru', 'atum', 'lombinho-porco', 'robalo', 'badejo', 'sardinha', 'camarao',
    'tofu', 'seitan', 'soja-texturizada', 'tempeh', 'ovo', 'edamame',
  ],
  carbs: ['arroz', 'batata', 'massa', 'feijao', 'batata-doce', 'grao', 'arroz-integral', 'lentilhas', 'massa-integral', 'quinoa', 'couscous', 'ervilhas'],
  fat: ['azeite', 'abacate', 'azeitonas', 'tahini', 'nozes', 'sementes-abobora'],
  plants: ['brocolos', 'tomate', 'espinafres', 'cenoura', 'feijao-verde', 'alface', 'couve', 'couve-flor', 'curgete', 'pimento', 'cogumelos'],
};

/** `share`: the part of the day in this meal, against the others. */
type MealTemplate = { name: string; share: number; menu: Menu };
const BREAKFAST: MealTemplate = { name: 'Pequeno-almoço', share: 25, menu: LIGHT };
const LUNCH: MealTemplate = { name: 'Almoço', share: 35, menu: MAIN };
const SNACK: MealTemplate = { name: 'Lanche', share: 15, menu: LIGHT };
const DINNER: MealTemplate = { name: 'Jantar', share: 30, menu: MAIN };
const SUPPER: MealTemplate = { name: 'Ceia', share: 15, menu: LIGHT };

/** By the number of meals a day. */
export const MEALS: Record<number, MealTemplate[]> = {
  3: [BREAKFAST, LUNCH, DINNER],
  4: [BREAKFAST, LUNCH, SNACK, DINNER],
  5: [BREAKFAST, LUNCH, SNACK, DINNER, SUPPER],
};
