# Plano para Claude Code: app de treino pessoal (estilo Liftoff)

20 de dez. de 2026 · @Luís Oliveira

## Contexto e objetivo

Constrói uma app Android pessoal de registo de treinos de ginásio, inspirada no Liftoff, que funciona offline e guarda tudo no telemóvel do Luís. É para um único utilizador e não vai para a Play Store.

O Luís quer três coisas: registar um treino depressa no ginásio, criar rotinas personalizadas e ver ranks (um nível por exercício e um rank geral). Programa em Python e web, por isso o código tem de ser simples de ler e de alterar por ele.

Sucesso é usar a app num treino real sem fricção. Falha, mesmo que tudo “funcione”, é perder um treino a meio, ou o registo de uma série ser mais lento do que escrever numa nota. A gamificação nunca pode atrasar o registo.

## Âmbito

A v1 cobre registo, rotinas, histórico e ranks, tudo local. Tudo o que precise de contas ou de rede fica de fora.

**Dentro**

- Registo de treino com séries (peso, repetições, aquecimento), notas e temporizador de descanso.
- Rotinas personalizadas (exercícios, séries e repetições alvo, descanso por exercício).
- Biblioteca de exercícios (base open source) mais exercícios criados pelo utilizador.
- Histórico, recordes pessoais (PRs) e gráfico de 1RM estimado por exercício.
- Ranks por exercício e rank geral, com registo de peso corporal.
- Cópia de segurança em JSON (exportar e importar) e exportação CSV. Versão web opcional publicada na Vercel (Tarefa 14).

**Fora**

- Contas, nuvem, amigos, feed, leaderboards, pagamentos, anúncios, analytics.
- iOS, Health Connect, relógios, nutrição, imagens ou vídeos de exercícios.
- Outros idiomas: a interface é só em português europeu.

**Anti-objetivos**

- Nada pode exigir internet para ser usado.
- Nenhuma ação pode apagar histórico sem confirmação explícita.

## Stack e restrições globais

A app é Expo com TypeScript, SQLite local e testes sobre a lógica pura. Estas restrições valem para todas as tarefas.

- **Framework:** Expo (SDK estável mais recente; confirma-o na documentação oficial antes de começar), React Native, TypeScript com `strict`, `expo-router`.
- **Dados:** `expo-sqlite` com SQL escrito à mão e uma camada de repositórios. Migrações versionadas com `PRAGMA user_version`. Chaves estrangeiras ligadas.
- **Estado do treino ativo:** `zustand` só como cache. Cada alteração grava logo no SQLite.
- **Gráficos:** `react-native-svg` (ou `react-native-gifted-charts` se poupar tempo).
- **Notificações:** `expo-notifications`, só locais.
- **Testes:** `jest-expo` e `@testing-library/react-native`. A lógica de domínio vive em `src/domain`, sem imports de `react-native`. Os testes de base de dados usam `better-sqlite3` em memória atrás da mesma interface `Db`.
- **Plataforma:** Android primeiro; a versão web da Tarefa 14 é um extra opcional. Instalação por APK: `eas build -p android --profile preview` ou build local. Em desenvolvimento usa Expo Go e passa a development build se algum módulo o exigir.
- **Unidades e formatos:** pesos em kg guardados como `REAL`, repetições inteiras. A UI aceita vírgula e ponto decimal (“82,5” e “82.5”). Datas em ISO 8601 UTC na base de dados, mostradas em `Europe/Lisbon`.
- **Idioma:** UI em português europeu. Identificadores, commits e comentários de código em inglês.
- **Rede:** nenhuma em runtime. A base de exercícios é copiada para `assets/exercises.json` e vai dentro da app.
- **Dependências:** usa só as listadas aqui e os módulos oficiais do Expo que as tarefas pedem (expo-sharing, expo-document-picker, expo-file-system, expo-keep-awake); qualquer outra tem de ser justificada em `DECISIONS.md`.

## Estrutura de ficheiros

A lógica de negócio fica em `src/domain` e `src/db`, testada sem UI. Os ecrãs em `app/` só ligam essas peças.

```text
app/                        # expo-router
  (tabs)/index.tsx          # Início: iniciar treino, rotinas
  (tabs)/history.tsx
  (tabs)/exercises.tsx
  (tabs)/ranks.tsx
  workout/[id].tsx          # treino ativo
  routine/[id].tsx          # editor de rotina
  exercise/[id].tsx         # detalhe: PRs, gráfico, histórico
  settings.tsx
src/
  domain/                   # TypeScript puro, sem react-native
    types.ts  e1rm.ts  volume.ts  records.ts  standards.ts  ranks.ts
  db/
    Db.ts                   # interface Db + adaptador expo-sqlite
    migrations.ts  seed.ts
    repos/ exercises.ts routines.ts workouts.ts bodyweight.ts settings.ts
  state/activeWorkout.ts    # zustand, cache do treino ativo
  services/ restTimer.ts backup.ts
  ui/                       # componentes partilhados
assets/exercises.json       # base de exercícios copiada no build
tests/                      # espelha src/
DECISIONS.md                # escolhas tomadas durante a implementação
```

## Modelo de dados

São oito tabelas. Os PRs e os ranks não são guardados: calculam-se sempre a partir das séries, para que editar ou apagar um treino antigo os corrija sozinho.

| Tabela | Colunas | Notas |
| --- | --- | --- |
| `exercises` | `id` TEXT PK, `name`, `muscle_group`, `equipment`, `is_custom` 0/1, `ranked_key` NULL, `archived` 0/1 | `ranked_key` ∈ `bench`, `squat`, `deadlift`, `ohp`, `row` |
| `routines` | `id`, `name`, `notes`, `created_at` |  |
| `routine_exercises` | `id`, `routine_id`, `exercise_id`, `position`, `target_sets`, `target_reps`, `rest_seconds` | `ON DELETE CASCADE` a partir da rotina |
| `workouts` | `id`, `routine_id` NULL, `name`, `started_at`, `ended_at` NULL, `notes` | treino ativo = `ended_at` NULL; só pode existir um |
| `workout_exercises` | `id`, `workout_id`, `exercise_id`, `position`, `note` | o mesmo exercício pode aparecer duas vezes |
| `sets` | `id`, `workout_exercise_id`, `position`, `weight_kg` REAL, `reps` INT, `is_warmup` 0/1, `completed_at` NULL | só conta se `completed_at` não for NULL |
| `bodyweight_log` | `id`, `date` (YYYY-MM-DD), `kg` REAL | um registo por dia, o último prevalece |
| `settings` | `key` PK, `value` | `sex` (`male`/`female`), `rest_default_seconds`, `rest_ends_at` |

Regras:

- Os ids são UUID em texto, gerados na app.
- Apagar um exercício com histórico é arquivá-lo (`archived = 1`). O histórico mantém o nome.
- Uma série **válida** para PRs, volume e ranks tem `completed_at` preenchido, `is_warmup = 0`, `reps >= 1` e `weight_kg > 0`.
- Exercícios de peso corporal (barras, paralelas) registam-se e aparecem no histórico, mas não têm rank na v1.

## Regras de domínio: 1RM, PRs e ranks

O rank de um exercício vem do 1RM estimado dividido pelo peso corporal, comparado com cinco limiares. Implementa tudo em `src/domain` como funções puras.

**1RM estimado (Epley)**

```latex
\mathrm{e1RM} = w \cdot \left(1 + \frac{r}{30}\right), \quad r \le 12
```

Com `r = 1` o e1RM é o próprio peso. Com `r > 12` não há e1RM (fica `null`), mas a série conta para o volume. Arredonda a 0,1 kg.

**Volume:** soma de `peso × reps` das séries válidas.

**Recordes (PRs):** percorre as séries válidas de um exercício por `completed_at`. Uma série é PR de *peso máximo* se o peso for estritamente maior que o de todas as anteriores, e PR de *e1RM* se o e1RM for estritamente maior. A primeira série válida de sempre não é PR, para não encher o primeiro treino de medalhas.

**Limiares (múltiplos do peso corporal, aplicados ao melhor e1RM)**

São valores iniciais aproximados, inspirados nas tabelas de força mais comuns. Ficam num só ficheiro, `src/domain/standards.ts`, fácil de afinar.

| Exercício (`ranked_key`) | Bronze | Prata | Ouro | Platina | Diamante |
| --- | --- | --- | --- | --- | --- |
| Supino (`bench`), homens | 0,50 | 0,75 | 1,25 | 1,75 | 2,00 |
| Agachamento (`squat`), homens | 0,75 | 1,25 | 1,75 | 2,50 | 3,00 |
| Peso morto (`deadlift`), homens | 1,00 | 1,50 | 2,25 | 3,00 | 3,50 |
| Press militar (`ohp`), homens | 0,35 | 0,55 | 0,80 | 1,10 | 1,40 |
| Remada com barra (`row`), homens | 0,50 | 0,75 | 1,10 | 1,50 | 1,90 |
| Supino, mulheres | 0,25 | 0,50 | 0,75 | 1,00 | 1,50 |
| Agachamento, mulheres | 0,50 | 0,75 | 1,25 | 1,75 | 2,25 |
| Peso morto, mulheres | 0,50 | 1,00 | 1,50 | 2,00 | 2,75 |
| Press militar, mulheres | 0,20 | 0,35 | 0,50 | 0,75 | 1,00 |
| Remada com barra, mulheres | 0,25 | 0,50 | 0,75 | 1,00 | 1,25 |

**Pontuação contínua por exercício.** Seja `ratio = e1RM / pesoCorporal` e `t1..t5` os limiares da tabela:

- `ratio < t1`: `score = ratio / t1` (entre 0 e 1).
- `t_i <= ratio < t_(i+1)`: `score = i + (ratio - t_i) / (t_(i+1) - t_i)`.
- `ratio >= t5`: `score = 5`.

O nível é `floor(score)`: 0 = Sem rank, 1 = Bronze, 2 = Prata, 3 = Ouro, 4 = Platina, 5 = Diamante. O progresso até ao nível seguinte é a parte fracionária (1 no nível máximo).

**Rank geral:** média dos `score` dos exercícios com pelo menos uma série válida e e1RM, passada pela mesma regra de nível e progresso. Sem exercícios com dados, o rank geral é “Sem rank”.

**Peso corporal e tabela:** usa o último registo de `bodyweight_log` e o `sex` das definições. Se faltar um dos dois, o ecrã de Ranks mostra um estado vazio com ação para os definir. Nunca calcules com valores em falta.

**Ligar exercícios aos ranks:** cada `ranked_key` aponta para exatamente um exercício da base (escolhe os ids em `assets/exercises.json`: supino plano com barra, agachamento livre com barra, peso morto convencional, press de ombros em pé com barra e remada curvada com barra). O utilizador pode associar um exercício personalizado a um `ranked_key`; nesse caso conta o melhor e1RM entre todos os exercícios associados.

**Temporizador de descanso:** guarda `endsAt` (milissegundos desde 1970), nunca um contador a decrementar. O tempo restante é `max(0, endsAt - agora)`. Agenda uma notificação local para `endsAt` e guarda `endsAt` em `settings.rest_ends_at`, para sobreviver a fechar a app.

## Ecrãs

O ecrã do treino ativo é o centro da app e tem de ser rápido com uma mão. Os outros ecrãs são simples.

| Ecrã | O que faz | Regras |
| --- | --- | --- |
| Início | Botão “Treino vazio” e lista de rotinas; tocar numa rotina inicia o treino | Com treino ativo, mostra uma faixa “Retomar treino” em vez de deixar iniciar outro |
| Treino ativo | Cronómetro desde `started_at`; lista de exercícios com séries; coluna “Anterior” com a última sessão do mesmo exercício (ex.: 80 × 8); campos de peso e reps; ✓ por série | ✓ grava `completed_at` e arranca o descanso. “Adicionar série” copia peso e reps da anterior. Aquecimento marca-se por série. Adicionar, remover e reordenar exercícios. Terminar pede confirmação, ignora séries não concluídas e grava `ended_at`. Descartar pede confirmação |
| Fim do treino | Resumo: duração, volume, séries, PRs batidos, subidas de rank | Aparece logo após terminar e não bloqueia a volta ao Início |
| Editor de rotina | Nome, exercícios, séries e reps alvo, descanso por exercício | Iniciar uma rotina cria as séries vazias; editar a rotina não altera treinos já feitos |
| Biblioteca | Pesquisa, filtro por músculo e equipamento, criar exercício personalizado | Arquivar em vez de apagar; escolher um `ranked_key` é opcional |
| Detalhe do exercício | PRs, gráfico de e1RM ao longo do tempo, sessões anteriores, rank | Gráfico de linha com um ponto por sessão (melhor e1RM) |
| Histórico | Treinos do mais recente para o mais antigo; detalhe, edição e remoção | Editar ou apagar um treino recalcula PRs e ranks |
| Ranks | Rank geral grande com barra de progresso; os cinco exercícios com nível, e1RM, rácio e kg que faltam para o próximo nível | Estado vazio se faltar peso corporal ou tabela |
| Definições | Peso corporal (com registo), tabela (`male`/`female`), descanso por defeito, exportar e importar cópia JSON, exportar CSV | Importar substitui tudo e pede confirmação |

Tema escuro por defeito (é uma app de ginásio), alvos de toque com pelo menos 48 dp e números em fonte tabular para não “saltarem” ao escrever.

## Plano de tarefas

São 14 tarefas, em ordem (a 14 é opcional). A lógica e a base de dados vêm primeiro, com testes, e os ecrãs depois. Cada tarefa deixa a app a compilar, os testes verdes e um commit.

**Ciclo de cada tarefa:** (1) escreve os testes listados e confirma que falham pelo motivo certo; (2) implementa o mínimo para passarem; (3) corre `npm test` e `npx tsc --noEmit`; (4) faz commit com uma mensagem curta em inglês. As assinaturas abaixo são contratos entre tarefas: não as renomeies. Os tipos de resultado que elas citam sem os definir (ActiveWorkout, WorkoutSummary, WorkoutListItem, WorkoutDetail, Routine, RoutineSummary, SeedExercise) defines-os tu, no ficheiro do repositório correspondente.

### Tarefa 1: Projeto base

- **Ficheiros:** `package.json`, `app.json`, `tsconfig.json` (`strict`), configuração do jest, `DECISIONS.md`, `tests/smoke.test.ts`.
- Cria o projeto com o template TypeScript e `expo-router` (confirma o comando atual na documentação do Expo). Instala as dependências da secção Stack. Acrescenta os scripts `test` e `typecheck`.
- **Pronto quando:** a app abre no Expo Go com quatro separadores vazios (Início, Histórico, Exercícios, Ranks), tema escuro, e `npm test` corre o teste de fumaça.

### Tarefa 2: 1RM, volume e recordes

- **Ficheiros:** `src/domain/types.ts`, `e1rm.ts`, `volume.ts`, `records.ts` e os testes em `tests/domain/`.
- **Produz:**

```ts
export type SetInput = { weightKg: number; reps: number; isWarmup: boolean; completedAt: string | null };
export type PerformedSet = SetInput & { setId: string };
export type RecordKind = 'heaviest' | 'e1rm';
export function estimateE1rm(weightKg: number, reps: number): number | null;
export function isValidSet(s: SetInput): boolean;
export function setVolume(s: SetInput): number;
export function totalVolume(sets: SetInput[]): number;
export function findRecords(sets: PerformedSet[]): { setId: string; kind: RecordKind }[];
```

- **Testes:** `estimateE1rm(100, 1) === 100`, `(100, 5) === 116.7`, `(80, 8) === 101.3`, `(100, 13) === null`, `(0, 5) === null`, `(100, 0) === null`. `setVolume` de 80 kg × 8 concluída e sem aquecimento é 640; com aquecimento ou por concluir é 0.
- **Testes de `findRecords`**, séries por ordem de `completedAt`: 60×5 (sem PR, é a primeira), 62,5×5 (PR `heaviest` e `e1rm`), 62,5×5 outra vez (sem PR, não é estritamente maior), 60×8 (PR `e1rm` com 76,0, não `heaviest`). Séries de aquecimento e por concluir são ignoradas. A função ordena por `completedAt` sozinha.

### Tarefa 3: Ranks

- **Ficheiros:** `src/domain/standards.ts`, `ranks.ts`, `tests/domain/ranks.test.ts`.
- **Produz:**

```ts
export type Sex = 'male' | 'female';
export type RankedKey = 'bench' | 'squat' | 'deadlift' | 'ohp' | 'row';
export type LevelInfo = { level: 0 | 1 | 2 | 3 | 4 | 5; name: string; progress: number };
export const STANDARDS: Record<Sex, Record<RankedKey, [number, number, number, number, number]>>;
export function liftScore(key: RankedKey, sex: Sex, e1rmKg: number, bodyweightKg: number): number;
export function levelOf(score: number): LevelInfo;
export function overallScore(scores: number[]): number;
export function nextThresholdKg(key: RankedKey, sex: Sex, e1rmKg: number, bodyweightKg: number): number | null;
```

- **Testes** (supino, homens, peso corporal 80): e1RM 100 dá score 3; 80 dá 2,5; 20 dá 0,5; 200 dá 5. `levelOf(2.5)` é `{level: 2, name: 'Prata', progress: 0.5}`; `levelOf(0.5)` é `{level: 0, name: 'Sem rank', progress: 0.5}`; `levelOf(5)` é `{level: 5, name: 'Diamante', progress: 1}`. `overallScore([3, 2]) === 2.5` e `overallScore([]) === 0`. `nextThresholdKg` com e1RM 80 dá 100; com e1RM 20 dá 40; no nível máximo dá `null`. `liftScore` com peso corporal 0 lança `RangeError`. Cada linha de `STANDARDS` é estritamente crescente.

### Tarefa 4: Base de dados e migrações

- **Ficheiros:** `src/db/Db.ts`, `src/db/migrations.ts`, `tests/helpers/memoryDb.ts`, `tests/db/migrations.test.ts`.
- **Produz:** a interface que todos os repositórios usam.

```ts
export interface Db {
  run(sql: string, params?: unknown[]): Promise<void>;
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}
export function createExpoDb(sqlite: SQLiteDatabase): Db;
export function migrate(db: Db): Promise<void>;
```

- `tests/helpers/memoryDb.ts` expõe `createMemoryDb(): Promise<Db>` com `better-sqlite3` em memória, já migrada.
- **Testes:** `migrate` cria as oito tabelas; correr duas vezes não falha e deixa `user_version = 1`; inserir uma série com `workout_exercise_id` inexistente falha (chaves estrangeiras ligadas); inserir um segundo treino com `ended_at` NULL falha (índice único parcial). `workouts.routine_id` usa `ON DELETE SET NULL`.

### Tarefa 5: Exercícios (dados)

- **Ficheiros:** `assets/exercises.json`, `src/db/seed.ts`, `src/db/repos/exercises.ts`, `tests/db/exercises.test.ts`.
- Copia para `assets/exercises.json` só os campos de que precisas (id, nome, músculo principal, equipamento) do repositório público `yuhonas/free-exercise-db`. Confirma a licença e o caminho do ficheiro antes de copiar.
- **Produz:**

```ts
export type Exercise = { id: string; name: string; muscleGroup: string; equipment: string | null; isCustom: boolean; rankedKey: RankedKey | null; archived: boolean };
export const RANKED_SEED_IDS: Record<RankedKey, string>;
export function seedExercises(db: Db, source: SeedExercise[]): Promise<void>;
export function createExercise(db: Db, input: { name: string; muscleGroup: string; equipment?: string; rankedKey?: RankedKey }): Promise<Exercise>;
export function listExercises(db: Db, filter?: { query?: string; muscleGroup?: string; equipment?: string; includeArchived?: boolean }): Promise<Exercise[]>;
export function archiveExercise(db: Db, id: string): Promise<void>;
export function setRankedKey(db: Db, id: string, key: RankedKey | null): Promise<void>;
```

- **Testes:** semear duas vezes dá o mesmo número de linhas; cada valor de `RANKED_SEED_IDS` existe no JSON e fica com `rankedKey` na base de dados; a pesquisa ignora maiúsculas; `createExercise` com nome repetido (sem distinguir maiúsculas) lança `Error('exercise_name_taken')`; um exercício arquivado some da lista por defeito e aparece com `includeArchived`.

### Tarefa 6: Biblioteca de exercícios (ecrã)

- **Ficheiros:** `app/(tabs)/exercises.tsx`, `app/exercise/new.tsx`, `tests/ui/exercises.test.tsx`.
- Lista com pesquisa e filtros por músculo e equipamento, e formulário “Novo exercício”. O arranque da app corre `migrate` e `seedExercises` uma vez.
- **Testes (testing-library):** a lista mostra os exercícios semeados; escrever na pesquisa filtra; criar um exercício personalizado fá-lo aparecer na lista.

### Tarefa 7: Rotinas

- **Ficheiros:** `src/db/repos/routines.ts`, `app/routine/[id].tsx`, `app/(tabs)/index.tsx`, `tests/db/routines.test.ts`.
- **Produz:**

```ts
export type RoutineItemInput = { exerciseId: string; targetSets: number; targetReps: number; restSeconds: number };
export function createRoutine(db: Db, input: { name: string; items: RoutineItemInput[] }): Promise<string>;
export function updateRoutine(db: Db, id: string, input: { name: string; items: RoutineItemInput[] }): Promise<void>;
export function getRoutine(db: Db, id: string): Promise<Routine | null>;
export function listRoutines(db: Db): Promise<RoutineSummary[]>;
export function deleteRoutine(db: Db, id: string): Promise<void>;
```

- **Testes:** criar e ler preserva a ordem dos exercícios; `updateRoutine` substitui os itens; `deleteRoutine` põe `routine_id` a NULL nos treinos já feitos e não os apaga; `targetSets` fora de 1..20 lança `Error('invalid_target_sets')`; nome vazio lança `Error('invalid_name')`.

### Tarefa 8: Treino ativo (núcleo da app)

- **Ficheiros:** `src/db/repos/workouts.ts`, `src/state/activeWorkout.ts`, `src/domain/parseDecimal.ts`, `app/workout/[id].tsx`, `tests/db/workouts.test.ts`, `tests/domain/parseDecimal.test.ts`, `tests/ui/workout.test.tsx`.
- **Produz:**

```ts
export function parseDecimal(input: string): number | null;
export function startWorkout(db: Db, input: { routineId?: string; name?: string; now: string }): Promise<string>;
export function getActiveWorkout(db: Db): Promise<ActiveWorkout | null>;
export function addExercise(db: Db, workoutId: string, exerciseId: string): Promise<string>;
export function addSet(db: Db, workoutExerciseId: string, init?: { weightKg?: number; reps?: number; isWarmup?: boolean }): Promise<string>;
export function updateSet(db: Db, setId: string, patch: { weightKg?: number; reps?: number; isWarmup?: boolean }): Promise<void>;
export function completeSet(db: Db, setId: string, nowIso: string): Promise<void>;
export function uncompleteSet(db: Db, setId: string): Promise<void>;
export function removeSet(db: Db, setId: string): Promise<void>;
export function removeExercise(db: Db, workoutExerciseId: string): Promise<void>;
export function reorderExercises(db: Db, workoutId: string, orderedIds: string[]): Promise<void>;
export function finishWorkout(db: Db, workoutId: string, nowIso: string): Promise<WorkoutSummary | null>;
export function discardWorkout(db: Db, workoutId: string): Promise<void>;
export function lastPerformance(db: Db, exerciseId: string, beforeIso: string): Promise<{ weightKg: number; reps: number }[]>;
```

- **Testes de `parseDecimal`:** `"82,5"` e `"82.5"` dão 82,5; `""`, `"abc"` e `"-5"` dão `null`.
- **Testes da base de dados:** iniciar a partir de uma rotina cria os exercícios pela ordem da rotina e `targetSets` séries vazias em cada; um segundo `startWorkout` com um treino ativo lança `Error('workout_already_active')`; `addSet` sem `init` copia peso e reps da última série do mesmo exercício neste treino, ou da última sessão anterior se for a primeira, ou 0 e 0; `finishWorkout` apaga as séries por concluir, grava `ended_at` e devolve o resumo; sem nenhuma série concluída apaga o treino e devolve `null`; `lastPerformance` devolve as séries válidas da sessão terminada mais recente anterior a `beforeIso`, por ordem de posição. updateSet com peso acima de 1000 kg ou reps acima de 100 lança Error(‘invalid\_set’).
- **Teste de retoma:** depois de várias alterações, criar um store novo sobre a mesma base de dados e chamar `getActiveWorkout` devolve exatamente o mesmo treino. Toda a alteração grava na base de dados antes de atualizar o store.
- **Teste de UI:** tocar em ✓ numa série chama `completeSet`; o botão Terminar pede confirmação; tocar em ✓ com reps vazias ou a zero não grava a série e assinala o campo.

### Tarefa 9: Temporizador de descanso

- **Ficheiros:** `src/services/restTimer.ts`, `tests/services/restTimer.test.ts`.
- **Produz:**

```ts
export function remainingSeconds(endsAt: number, now: number): number;
export function startRest(db: Db, seconds: number, now?: number): Promise<number>;
export function cancelRest(db: Db): Promise<void>;
export function restoreRest(db: Db, now?: number): Promise<number | null>;
```

- **Testes** (com `expo-notifications` simulado): `remainingSeconds(10_000, 4_100) === 6` e nunca negativo; `startRest(db, 90)` agenda exatamente uma notificação local, grava `rest_ends_at` e devolve `endsAt`; iniciar outro descanso cancela a notificação anterior; `cancelRest` cancela e limpa; `restoreRest` devolve `null` se o descanso já acabou.
- Cria o canal de notificações Android e pede a permissão na primeira vez que um treino começa. Se o Luís recusar, o temporizador continua a funcionar dentro da app.

### Tarefa 10: Histórico e detalhe do exercício

- **Ficheiros:** `src/db/repos/history.ts`, `app/(tabs)/history.tsx`, `app/exercise/[id].tsx`, `tests/db/history.test.ts`.
- **Produz:**

```ts
export function listWorkouts(db: Db, opts?: { limit?: number; beforeIso?: string }): Promise<WorkoutListItem[]>;
export function getWorkoutDetail(db: Db, id: string): Promise<WorkoutDetail | null>;
export function deleteWorkout(db: Db, id: string): Promise<void>;
export function exerciseHistory(db: Db, exerciseId: string): Promise<PerformedSet[]>;
export function bestE1rmBySession(db: Db, exerciseId: string): Promise<{ date: string; e1rm: number }[]>;
```

- **Testes:** `listWorkouts` devolve do mais recente para o mais antigo e só treinos terminados; `deleteWorkout` remove também as séries e `findRecords(exerciseHistory(...))` deixa de contar os PRs desse treino; `bestE1rmBySession` exclui aquecimento, séries por concluir e séries com mais de 12 reps, e vem por ordem de data. Cria também toLisbonDate(iso: string): string em src/domain/dates.ts, com o teste toLisbonDate(‘2026-06-15T23:30:00Z’) === ‘2026-06-16’. Um exercício repetido no mesmo treino não duplica séries: exerciseHistory devolve cada setId uma só vez.
- O detalhe mostra PRs (com a data), o gráfico de linha de `bestE1rmBySession` e as sessões anteriores.

### Tarefa 11: Peso corporal, definições e ranks

- **Ficheiros:** `src/db/repos/bodyweight.ts`, `src/db/repos/settings.ts`, `src/domain/rankView.ts`, `app/(tabs)/ranks.tsx`, `app/settings.tsx`, `tests/db/ranks.test.ts`.
- **Produz:**

```ts
export function setBodyweight(db: Db, date: string, kg: number): Promise<void>;
export function latestBodyweight(db: Db): Promise<number | null>;
export function getSetting(db: Db, key: string): Promise<string | null>;
export function setSetting(db: Db, key: string, value: string): Promise<void>;
export type RanksView =
  | { status: 'missing_bodyweight' | 'missing_sex' }
  | { status: 'ok'; overall: LevelInfo; lifts: { key: RankedKey; name: string; e1rm: number | null; ratio: number | null; score: number; level: LevelInfo; nextTargetKg: number | null }[] };
export function computeRanks(db: Db): Promise<RanksView>;
export function rankUps(before: RanksView, after: RanksView): { key: RankedKey | 'overall'; from: number; to: number }[];
```

- **Testes:** com uma série de supino 100×1, peso corporal 80 e `sex = male`, o score do supino é 3 e o rank geral é Ouro; sem peso corporal devolve `missing_bodyweight`, sem `sex` devolve `missing_sex`; exercícios sem dados têm `e1rm: null` e não entram na média do rank geral; um exercício personalizado associado a `squat` conta para o agachamento; mudar `sex` muda o score; `setBodyweight` fora de 20..400 kg lança `RangeError` e um segundo registo no mesmo dia substitui o primeiro; `rankUps` devolve só as subidas.
- O resumo de fim de treino calcula os ranks antes e depois (sem e com esse treino) e mostra as subidas.

### Tarefa 12: Cópia de segurança e CSV

- **Ficheiros:** `src/services/backup.ts`, `tests/services/backup.test.ts`, botões em `app/settings.tsx`.
- **Produz:**

```ts
export type BackupV1 = { version: 1; exportedAt: string; tables: Record<string, unknown[]> };
export function exportBackup(db: Db): Promise<BackupV1>;
export function importBackup(db: Db, data: unknown): Promise<void>;
export function exportCsv(db: Db): Promise<string>;
```

- **Testes:** exportar e importar numa base de dados nova dá tabelas iguais; `version: 2` lança `Error('invalid_backup')` e deixa a base de dados intacta; uma série que aponta para um `workout_exercise_id` inexistente também é rejeitada sem alterar nada (tudo numa transação); o CSV tem o cabeçalho `date,workout,exercise,set,weight_kg,reps,warmup` e põe entre aspas e escapa vírgulas e aspas nos nomes.
- A UI usa `expo-sharing` para exportar e `expo-document-picker` para importar. Importar pede confirmação a avisar que substitui tudo.

### Tarefa 13: Acabamento e APK

- Mantém o ecrã ligado durante um treino ativo (`expo-keep-awake`). O botão Voltar no treino ativo não o descarta: sai do ecrã e a faixa “Retomar treino” fica no Início.
- Ícone e splash simples, estados vazios com ação (sem rotinas, sem histórico, sem ranks), mensagens de erro em português.
- Corre `npx expo-doctor`, gera o APK com `eas build -p android --profile preview` e escreve um `README.md` curto: como instalar, como atualizar sem perder dados e como fazer cópia de segurança.
- **Teste manual num treino real**, com este checklist: iniciar uma rotina, registar 3 exercícios com o telemóvel a bloquear entre séries, fechar a app a meio e retomar, terminar, ver o resumo, exportar a cópia e importá-la num telemóvel limpo (ou após limpar os dados da app).

### Tarefa 14: Versão web na Vercel (opcional, depois da 13)

- **Objetivo:** a mesma app acessível por um URL e instalável como PWA, como alternativa ao APK. Android continua a ser a plataforma principal: a web é um extra e não pode mudar o comportamento da versão Android.
- **Ficheiros:** `src/db/webDb.ts`, `vercel.json`, secção `web` do `app.json`, `public/sw.js` (service worker), `tests/db/webDb.test.ts`, secção “Versão web” no `README.md`.
- **Produz:**

```ts
export function createWebDb(): Promise<Db>;
```

- **Base de dados na web:** `expo-sqlite` na web ainda é experimental e exige cabeçalhos COOP/COEP. Usa `sql.js` (WebAssembly) com persistência em IndexedDB atrás da mesma interface `Db`, ou o suporte web do `expo-sqlite` se na altura for estável. Decide, e regista a escolha em `DECISIONS.md`. Os repositórios e as migrações não mudam.
- **Diferenças a tratar com `Platform.OS === 'web'`:** o descanso fica só como contador dentro da app (sem notificação nem erro); exportar é um download de ficheiro e importar usa `<input type="file">`; `expo-keep-awake` só se estiver disponível.
- **Testes:** a suite de migrações da Tarefa 4 passa a correr com `describe.each` sobre `createMemoryDb` e `createWebDb` (este com `sql.js` em Node); `startRest` na web não lança erro e não agenda notificações.
- **Vercel:** `vercel.json` com `buildCommand: "npx expo export -p web"`, `outputDirectory: "dist"` e um rewrite de todas as rotas para `/index.html`. Acrescenta os cabeçalhos COOP/COEP só se a opção escolhida os exigir. O service worker faz cache dos ficheiros estáticos, para a app abrir sem rede depois da primeira visita.
- **Deploy:** o Luís liga o repositório do GitHub à Vercel (ou corre `vercel --prod` depois de `vercel login`). Cada push para `main` faz deploy de produção e cada branch tem um preview. Não guardes tokens nem segredos no repositório; a app não precisa de nenhum.
- **Dados:** na web ficam no browser, separados dos do telemóvel. Para os passar de um lado para o outro usa a cópia JSON da Tarefa 12.
- **Pronto quando:** o URL de produção abre, instala-se como PWA no Chrome do Android, cria e termina um treino, e volta a abrir em modo avião depois da primeira visita.

## Casos limite a testar

O plano descreve o uso normal. Estas situações são as mais prováveis de falhar numa app de ginásio, e cada uma tem um teste na tarefa indicada.

| Situação | Comportamento esperado | Teste |
| --- | --- | --- |
| A app fecha ou é morta a meio do treino | Retoma com todas as séries e com o descanso em curso | Tarefa 8 (retoma) e Tarefa 9 (`restoreRest`) |
| ✓ com peso ou reps vazios ou a zero | Não grava a série como concluída; o campo fica assinalado | Tarefa 8 (UI): ✓ com reps vazio não chama `completeSet` |
| Valores absurdos (peso acima de 1000 kg, reps acima de 100) ou vírgula decimal | Vírgula e ponto aceitam-se; valores absurdos são rejeitados com mensagem | Tarefa 8: `updateSet` lança `Error('invalid_set')` |
| Ranks sem peso corporal ou sem `sex` | Estado vazio com ação, sem `NaN`, `Infinity` nem crash | Tarefa 11 |
| Apagar rotina ou exercício com histórico | O histórico mantém-se e o nome continua visível | Tarefas 5 e 7 |
| Treino perto da meia-noite ou na mudança de hora | A data mostrada é a de Lisboa: `toLisbonDate('2026-06-15T23:30:00Z') === '2026-06-16'` | Tarefa 10: `toLisbonDate(iso: string): string` em `src/domain/dates.ts` |
| Mesmo exercício duas vezes no mesmo treino | Cada série conta uma vez para PRs, volume e gráfico | Tarefa 10: `exerciseHistory` devolve cada `setId` uma vez |
| Backup corrompido ou de outra versão | Rejeitado sem alterar nenhum dado | Tarefa 12 |

## Regras de trabalho e definição de pronto

A app está pronta quando as 13 tarefas estão feitas e o Luís consegue fazer um treino real sem dar por falta de nada. Para arrancar, guarda este documento como `PLAN.md` na raiz de uma pasta vazia, abre o Claude Code e envia:

```text
Lê PLAN.md e implementa as tarefas pela ordem, uma de cada vez, seguindo o ciclo descrito (testes primeiro, depois implementação, depois commit). Pára no fim das tarefas 3, 8, 13 e 14 e mostra-me o que ficou a funcionar. Se algo no plano for ambíguo e mudar o que eu vejo na app, pergunta-me; se não mudar, decide e regista em DECISIONS.md.
```

**Regras de trabalho**

- Uma tarefa de cada vez. Não adiantes código de tarefas seguintes.
- Antes de cada commit corre `npm test` e `npx tsc --noEmit`. Commits pequenos, com mensagens em inglês no imperativo.
- Se uma API do Expo ou de uma biblioteca for diferente do que o plano assume, segue a documentação oficial atual e regista a diferença em `DECISIONS.md`.
- Dependências: as listadas na secção Stack mais os módulos oficiais do Expo que as tarefas pedem (`expo-sharing`, `expo-document-picker`, `expo-file-system`, `expo-keep-awake`). Qualquer outra tem de ser justificada em `DECISIONS.md`.
- Não inventes dados de exercícios: usa só os da base copiada.
- Nada fora do âmbito. Ideias novas vão para uma lista “Ideias” em `DECISIONS.md`, não para o código.
- Os limiares de `standards.ts` são aproximados. O ecrã de Ranks diz “tabela aproximada” e indica onde se afina.

**Definição de pronto**

- As tarefas 1 a 13 concluídas (a 14 é opcional), `npm test` e `npx tsc --noEmit` sem erros.
- O APK instala num Android real e o checklist manual da Tarefa 13 passa.
- A app funciona toda em modo avião.
- `README.md` e `DECISIONS.md` atualizados.
