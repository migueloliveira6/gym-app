# Melhorias do primeiro teste: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir os cinco pontos que o Luís encontrou ao treinar com a app: filtros no treino, mais ranks, ranks no fim do treino, exercícios já feitos e exemplos de como se faz cada um.

**Architecture:** Tudo continua calculado a partir das séries guardadas: não há migrações. O que é fixo por exercício (músculos secundários, tipo, fotografias) vem da mesma base livre da lista atual e vive em `assets/`. O rank de um exercício é o do exercício principal mais parecido, com os limiares multiplicados por um fator.

**Tech Stack:** Expo SDK 58, react-native-svg, jest-expo. Sem dependências novas na app. O `sharp` só é usado por um script, à mão.

**Pedido e respostas (26 dez. 2026):**
- "Quando se inicia um treino vazio, ao adicionar exercícios não tem filtros."
- "Queria colocar mais ranks nos exercícios": **as duas coisas**, ou seja, rank em todos os exercícios com peso e três divisões por nível. O rank geral continua a ser a média dos cinco principais.
- "Quando acabo um treino quero também ver os ranks de cada exercício."
- "Que memorizasse nos exercícios os que já fiz": os já feitos aparecem primeiro na lista, com o que fizeste da última vez.
- "Um exemplo de como se faz o exercício": **só fotografias** (início e fim), mais um mapa do corpo com os músculos a vermelho.

## Global Constraints

- PRs e ranks nunca se guardam. Nunca calcular sem peso corporal ou sem tabela.
- As assinaturas do `PLAN.md` mantêm o nome. `levelOf`, `liftScore`, `nextThresholdKg` e os testes deles não mudam.
- Dados de exercícios só de `yuhonas/free-exercise-db` (domínio público). Fotografias apenas redimensionadas.
- Texto da interface em português europeu. Código, comentários e commits em inglês.
- Área de toque ≥ 48 dp. Cores só de `src/ui/theme.ts`, texto só por `Text`, ícones só por `Icon`.
- Sem rede em runtime no Android. Na web, tudo tem de funcionar em modo avião depois de guardado.
- Ciclo por tarefa: teste a falhar → mínimo → testes e `npx tsc --noEmit` → commit.

## Review Focus

1. **Exercício só com peso corporal, elásticos ou séries acima de 12 reps:** no fim do treino diz porque não tem rank, sem `NaN`. (Task 4)
2. **Peso corporal registado só depois do treino:** o resumo mostra os ranks ao voltar das Definições. (Task 4)
3. **kg em falta para a divisão seguinte:** atingir o valor mostrado sobe mesmo de divisão, com qualquer fator e peso corporal. (Tasks 2 e 3)
4. **Exercício personalizado ou sem fotografia:** a página e a lista abrem na mesma, com o mapa dos músculos. (Task 5)
5. **Rede fraca enquanto as fotografias se guardam:** a app instala-se e abre na mesma, e continua a guardar da próxima vez. (Task 6)

---

### Task 1: Filtros no treino e "Já fizeste"

**Files:** Modify `src/ui/ExercisePicker.tsx`, `src/ui/ExerciseBrowser.tsx`, `src/db/repos/history.ts`, `app/routine/[id].tsx`. Test `tests/ui/workout.test.tsx`, `tests/ui/exercises.test.tsx`, `tests/db/history.test.ts`.

**Interfaces — Produces:** `lastDoneByExercise(db: Db): Promise<Record<string, LastDone>>`, com `LastDone = { startedAt: string; weightKg: number; reps: number }`: a série mais pesada (depois, com mais reps) do último treino terminado que tem uma série concluída, sem aquecimentos.

- [ ] Teste `lastDoneByExercise`: conta peso corporal (0 kg); ignora aquecimentos, treinos por terminar e séries por fazer; devolve o último treino, não o melhor.
- [ ] Teste no treino: "Adicionar exercício" → "Filtros" → "Peito" deixa só os de peito; o filtro fica para o exercício seguinte.
- [ ] Teste na lista: os já feitos vêm primeiro, sob "Já fizeste", do mais recente para o mais antigo, com "Última vez: há 2 dias, 110 kg × 1"; o resto fica sob "Todos os outros". Sem nada feito não há títulos. A pesquisa e os filtros aplicam-se aos dois grupos.
- [ ] Implementar. O `ExercisePicker` perde a opção `filters`: os filtros estão sempre lá.
- [ ] Commit `Show the filters in the workout, and the exercises already done first`.

### Task 2: Divisões I, II e III

**Files:** Modify `src/domain/ranks.ts`, `src/domain/rankView.ts`, `app/(tabs)/ranks.tsx`, `app/summary.tsx`. Test `tests/domain/ranks.test.ts`, `tests/db/ranks.test.ts`, `tests/ui/ranks.test.tsx`.

**Interfaces — Produces:**
- `Thresholds = [number, number, number, number, number]`
- `scoreFor(t: Thresholds, e1rmKg: number, bodyweightKg: number): number` (o `liftScore` passa a usá-la)
- `kgForScore(t: Thresholds, score: number, bodyweightKg: number): number`, arredondado para cima a 0,1 kg
- `StepInfo = LevelInfo & { step: number }`, `STEP_NAMES` (14 nomes: "Sem rank", "Bronze I", … "Platina III", "Diamante"), `MAX_STEP = 13`
- `stepOf(score: number): StepInfo` (`name` com divisão, `progress` até ao passo seguinte), `scoreOfStep(step: number): number`

- [ ] Testes: `stepOf(1)` Bronze I; `stepOf(2.5)` Prata II com 0,5; `stepOf(4.99)` Platina III; `stepOf(5)` Diamante; `stepOf(0.5)` Sem rank com 0,5. Supino, homem, 80 kg: Prata III a partir de 86,7 kg.
- [ ] Teste: para cada linha de `STANDARDS`, pesos corporais 50 a 120 kg e cada passo, `kgForScore` chega ao passo e 0,1 kg a menos não.
- [ ] `RanksView.overall` e `lift.level` passam a `StepInfo`; `nextTargetKg` é o do passo seguinte. `rankUps` compara passos.
- [ ] Commit `Split each rank level in three divisions`.

### Task 3: Rank em todos os exercícios com peso

**Files:** Create `src/domain/exerciseInfo.ts`, `src/domain/exerciseStandards.ts`. Modify `assets/exercises.json` (mais `secondaryMuscles`, `mechanic` e `category`, copiados da fonte), `src/db/repos/history.ts`, `src/domain/rankView.ts`, `app/(tabs)/ranks.tsx`, `app/exercise/[id].tsx`. Test `tests/domain/exerciseStandards.test.ts`, `tests/db/ranks.test.ts`, `tests/ui/ranks.test.tsx`, `tests/ui/history.test.tsx`.

**Interfaces — Produces:**
- `exerciseInfo(id: string): { secondaryMuscles: string[]; mechanic: 'compound' | 'isolation' | null; category: string } | null`
- `rankScale(e: { id: string; muscleGroup: string; equipment: string | null; rankedKey: RankedKey | null }): { lift: RankedKey; factor: number } | null`; `null` quer dizer sem rank
- `setsByExercise(db, opts?: { excludeWorkoutId?: string }): Promise<{ exercise: RankableExercise; sets: PerformedSet[] }[]>` (substitui `setsByRankedKey`)
- `Rank = { key: string; name: string; e1rm; ratio; score; level: StepInfo; nextTargetKg; nextLevelKg }`; `RanksView` ganha `exercises: Rank[]` (feitos, não ligados aos cinco, do mais alto para o mais baixo)
- `exerciseRank(db: Db, exercise: Exercise): Promise<{ status: 'missing_bodyweight' | 'missing_sex' } | { status: 'ok'; rank: Rank } | null>`

Regra: ligado a um dos cinco → esse, fator 1. Senão, fator próprio na tabela. Senão, fator do músculo (composto ou isolado) × fator do equipamento. Sem rank: peso corporal, elásticos, bolas, rolo, "outro", alongamentos, cardio, pliometria e uma lista curta em que o peso não mede força. Com halteres conta o peso de um.

- [ ] Testes: todos os ids da tabela existem no JSON; todos os fatores entre 0,05 e 2; cada exercício de força com barra, halteres, cabo, máquina, kettlebell ou barra EZ tem rank ou está na lista de exceções; `Dumbbell_Flyes` tem rank e não conta para o geral; um personalizado com halteres tem rank; elevações e elásticos não.
- [ ] Separador Ranks: secção "Outros exercícios". Página do exercício: cartão com o rank, a barra de progresso e os kg em falta; sem séries, diz a partir de quantos kg se chega a Bronze I; sem peso corporal, o que falta e "Abrir definições".
- [ ] Commit `Rank every exercise done with weight`.

### Task 4: Ranks no fim do treino

**Files:** Modify `src/db/repos/workouts.ts` (`WorkoutSummary.exercises: { id: string; name: string }[]`), `src/domain/rankView.ts`, `src/state/activeWorkout.ts` (sai `lastRankUps`), `app/summary.tsx`. Test `tests/db/ranks.test.ts`, `tests/db/workouts.test.ts`, `tests/ui/ranks.test.tsx`.

**Interfaces — Produces:** `workoutRanks(db: Db, workoutId: string, exerciseIds: string[]): Promise<{ status: 'missing_bodyweight' | 'missing_sex' } | { status: 'ok'; overall: StepInfo; ups: RankUp[]; ranks: Record<string, Rank | null> }>`. `RankUp` ganha `name`.

- [ ] Testes: cada exercício do treino com o seu rank e "Subiu de Prata I"; peso corporal e séries acima de 12 reps com a razão; sem peso corporal, "Abrir definições" e, ao voltar, os ranks aparecem.
- [ ] O ecrã calcula os ranks quando fica visível, em vez de os ler do store.
- [ ] Commit `Show the rank of every exercise when a workout ends`.

### Task 5: Como se faz: fotografias e músculos

**Files:** Create `scripts/fetch-exercise-photos.js`, `assets/photos/*.webp`, `src/ui/exercisePhotos.ts` (gerado), `src/ui/ExercisePhotos.tsx`, `src/ui/bodyShapes.ts` (formas do `react-native-body-highlighter`, MIT), `src/ui/MuscleMap.tsx`. Modify `src/ui/theme.ts`, `app/exercise/[id].tsx`, `app/workout/[id].tsx`, `src/ui/ExerciseBrowser.tsx`. Test `tests/ui/exerciseGuide.test.tsx`.

**Interfaces — Produces:** `ExercisePhotos({ id, name })`, `ExerciseThumb({ id })`, `MuscleMap({ primary: string; secondary: string[] })`. Uma imagem por exercício com as duas fotografias lado a lado (2 × 480×320, WebP).

- [ ] Testes: cada entrada do mapa gerado tem ficheiro e exercício, e vice-versa; todos os 17 músculos têm forma; a página mostra "Início" e "Fim" e o mapa; sem fotografia mostra só o mapa; no treino, ⋯ → "Como se faz" abre as duas coisas.
- [ ] Commit `Show how each exercise is done: photos and a muscle map`.

### Task 6: Fotografias em modo avião na web

**Files:** Modify `public/sw.js`, `scripts/web-precache.js`, `src/services/serviceWorker.web.ts`. Test `tests/web/serviceWorker.test.ts`.

As fotografias (cerca de 15 MB) saem de `precache.json` para `photos.json`. O service worker guarda-as aos poucos numa cache própria, que não é apagada nas versões novas, quando a página lhe envia `save-photos`. Falhar uma não estraga nada.

- [ ] Testes: a instalação não pede fotografias; `save-photos` guarda-as e não repete as que já tem; uma falha não impede as outras; uma versão nova mantém-nas e apaga só as que já não existem; uma resposta que não é imagem não se guarda.
- [ ] Commit `Save the exercise photos for offline use, a few at a time`.

### Task 7: Verificar e registar

- [ ] `npm test`, `npx tsc --noEmit`, `npm run build:web`, `npx expo export -p android`.
- [ ] No browser a 360 × 640 e 390 × 844: treino vazio → filtros → adicionar → terminar → ranks; Ranks; página de um exercício; "Como se faz"; lista com miniaturas. Sem erros na consola.
- [ ] `DECISIONS.md` (escolhas, fontes, licenças) e `CLAUDE.md` (o que mudou na arquitetura).
- [ ] Rever o ramo inteiro com o Review Focus à frente.
