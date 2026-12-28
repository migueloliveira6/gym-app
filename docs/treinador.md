# Como o Treinador decide

Regras fixas em TypeScript, em `src/domain/coach/`. Não há rede, AI nem sorte: as mesmas respostas dão o mesmo plano. Para afinar, muda os números nos ficheiros indicados e corre `npm test`; alguns testes fixam estes valores e têm de mudar com eles. Quando mudares regras, sobe `ENGINE_VERSION` em `coach.ts`. Os planos antigos ficam como foram feitos.

## Treino (`training.ts` e `slots.ts`)

1. **Dias:** 2 ou 3 são corpo inteiro. 4 são superior/inferior. 5 são superior, inferior, empurrar, puxar e pernas. 6 são empurrar, puxar e pernas, duas vezes. Se um dia da divisão ficar com menos de 3 vagas possíveis, todos passam a corpo inteiro.
2. **Séries por músculo e por semana:**

   | | Iniciante | Intermédio | Avançado |
   |---|---|---|---|
   | Ganhar massa | 10 | 14 | 18 |
   | Outros objetivos | 10 | 12 | 16 |
   | A mais num músculo priorizado | 2 | 3 | 4 |

   Uma série em que o músculo só ajuda conta meia. Gémeos e abdominais levam metade.
3. **Repetições e descanso:**

   | Objetivo | Compostos | Isolamentos |
   |---|---|---|
   | Força | 3 a 6, 180 s | 8 a 12, 90 s |
   | Massa | 6 a 10, 120 s | 10 a 12, 90 s |
   | Perder gordura, manter | 8 a 12, 90 s | 12 a 15, 60 s |

   Compostos só com o corpo: 8 a 15. Alguns exercícios têm a sua própria zona, em `slots.ts`.
4. **Minutos:** 5 de aquecimento, mais 40 s por série e o descanso. Se não couber, corta primeiro séries e isolamentos que não são prioridade, e diz quantas séries cortou.
5. **Exercícios:** cada dia tem vagas ("agachamento", "puxar vertical") e cada vaga uma lista por ordem de preferência. Fica o primeiro que o equipamento permite e que não carrega uma zona a evitar. Quando a vaga se repete na semana, usa o seguinte. "Variar exercícios" avança um em todas.
6. **Peso inicial:** o que o teu 1RM das últimas 12 semanas dá para o topo das repetições com 2 de reserva, arredondado a 2,5 kg. Sem 1RM do exercício, usa o do levantamento principal mais parecido. Sem nenhum, não sugere peso.

## Nutrição (`nutrition.ts`, `meals.ts` e `assets/foods.json`)

1. **Gasto:** Mifflin-St Jeor × atividade (1,2 / 1,375 / 1,55 / 1,725, mais 0,025 por dia de treino).
2. **Objetivo:** massa +10 %, perder gordura −20 %, força e manter 0. O corte nunca passa de 11 kcal por kg por dia, que é cerca de 1 % do peso por semana.
3. **Mínimo:** 1500 kcal para homens e 1200 para mulheres, nunca abaixo.
4. **Proteína por kg:** massa e força 1,8 g, perder gordura 2 g, manter 1,6 g. Acima de um IMC de 30 conta o peso que terias com IMC 30.
5. **Gordura:** 25 % das calorias e pelo menos 0,6 g por kg. O resto são hidratos.
6. **Refeições:** pequeno-almoço 25, almoço 35, lanche 15, jantar 30 e ceia 15 partes do dia. Cada uma acerta primeiro a proteína, depois a gordura e depois os hidratos, em passos de 5 g. O dia fica a ±5 % das calorias e ±10 g da proteína.
7. **Segurança:** menos de 18 anos não tem plano de nutrição. Com IMC abaixo de 18,5 não há corte de calorias.

## Sugestões da semana (`adapt.ts`)

Nada muda sem aceitares.

- **Subir peso:** topo das repetições em todas as séries, em 2 treinos seguidos. +2,5 kg nos compostos; nos isolamentos +1 kg abaixo de 20 kg e +2 kg a partir daí.
- **Baixar peso:** abaixo do mínimo de repetições em 2 treinos seguidos. Cerca de 5 % se foi em alguma série, até 10 % se foi em todas.
- **Calorias:** compara a média dos últimos 7 dias com a de duas semanas antes. Precisa de 2 pesagens em cada uma e de 14 dias com as mesmas calorias; sem isso, pede para te pesares.

   | Objetivo | Ritmo esperado por semana |
   |---|---|
   | Perder gordura | −1 % a −0,5 % |
   | Ganhar massa | +0,25 % a +0,5 % |
   | Força, manter | −0,25 % a +0,25 % |

   Até 0,25 pontos fora do ritmo muda 100 kcal, mais do que isso 200.
- **Menos dias:** duas semanas completas seguidas (segunda a domingo) com menos treinos do que o plano.
- **Rejeitar** um peso ou umas calorias recomeça a contagem; rejeitar menos dias espera mais duas semanas completas.
