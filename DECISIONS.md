# Decisões

Escolhas tomadas durante a implementação do `PLAN.md` que o plano não fixava, ou em que a realidade era diferente do que o plano assumia.

## Tarefa 1: Projeto base

- **Expo SDK 58** (o mais recente em dez. 2026), criado com `npx create-expo-app@latest --template default`. Com o SDK 58, o `jest-expo` exige Jest 30.
- **Rotas em `app/` na raiz.** O template atual põe as rotas em `src/app/`; o plano fixa `app/` para os ecrãs e `src/` para a lógica, por isso segui o plano. Nunca criar `src/app/`: o expo-router passaria a usá-la em vez de `app/`.
- **Tabs nativas** (`expo-router/native-tabs`, a barra Material do Android) em vez das tabs em JavaScript, que o expo-router já marca como obsoletas. Os ícones Material (`md="home"`, etc.) exigem o **`expo-symbols`**, um módulo oficial do Expo que já vinha no template: fica como dependência extra justificada.
- **Retirados** os módulos que só o código de exemplo do template usava: `@expo/ui`, `expo-device`, `expo-glass-effect`, `expo-image`, `expo-web-browser`.
- **Mantidos** do template: `react-dom` e `react-native-web` (pré-visualização no browser e Tarefa 14) e `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`, `react-native-reanimated` e `react-native-worklets`, de que o expo-router depende.
- **`npm test` corre `jest` uma vez** (a documentação do Expo sugere `jest --watchAll`, que nunca termina e não serve para o ciclo de cada tarefa). `npm run typecheck` corre `tsc --noEmit`.
- **TypeScript 6** já não inclui os `@types` sozinho: o `tsconfig.json` tem `"types": ["jest"]`, como a documentação do Expo indica.
- **Testes** só em `tests/` (`jest.roots`). `tests/setup.ts` substitui o `react-native-safe-area-context` pelo mock oficial.
- **Nome da app: "Treino"** (o plano não dá nome). Provisório: fácil de mudar em `app.json`.

## Tarefa 2: 1RM, volume e recordes

- **`isValidSet` vive em `src/domain/volume.ts`** (o plano lista a função mas não o ficheiro); `records.ts` importa-a de lá.
- **O primeiro e1RM de sempre também não é PR.** O plano diz que a primeira série válida não é PR. Se essa série tiver mais de 12 reps (sem e1RM), a primeira série seguinte com e1RM também não conta como PR de e1RM, pela mesma razão: não há nada anterior para bater.
- **Uma série com mais de 12 reps pode ser PR de peso máximo**, só não de e1RM.

## Tarefa 3: Ranks

- **`nextThresholdKg` arredonda para cima a 0,1 kg** (ex.: 0,35 × 82,5 = 28,875 → 28,9), para que atingir o valor mostrado suba mesmo de nível. Antes de arredondar, descarta o ruído de vírgula flutuante abaixo de 0,001 kg (0,35 × 80 dá 28,000000000000004 e tem de mostrar 28).
- **`liftScore` lança `RangeError`** para peso corporal 0, negativo ou `NaN` (o plano só pede o 0).
- `Sex`, `RankedKey` e a lista `RANKED_KEYS` vivem em `standards.ts`; `LevelInfo` e `LEVEL_NAMES` em `ranks.ts`.

## Tarefa 4: Base de dados e migrações

- **Um só treino ativo** garantido por um índice único parcial sobre a expressão `(ended_at IS NULL)`: todos os treinos ativos teriam o mesmo valor indexado. (Um índice único sobre `ended_at` não serviria, porque o SQLite trata cada NULL como distinto.)
- **`Db.transaction` aceita transações dentro de transações**: a de fora usa `BEGIN`/`COMMIT` e as de dentro usam `SAVEPOINT`, para que uma falha interna só desfaça o seu próprio trabalho. Limite conhecido: duas transações lançadas ao mesmo tempo (sem `await` entre elas) são tratadas como encaixadas. Os repositórios esperam sempre cada operação, por isso isto não acontece na app.
- **`migrate` liga as chaves estrangeiras** (`PRAGMA foreign_keys = ON`) antes de tudo, porque é por ligação e não funciona dentro de uma transação. Corre em cada arranque da app.
- **Restrições extra no esquema**: `CHECK` nos campos 0/1 e em `ranked_key`, `UNIQUE` em `bodyweight_log.date` (um registo por dia), `ON DELETE CASCADE` de treino → exercícios do treino → séries, e índices nas chaves estrangeiras mais usadas.
- **O adaptador `createExpoDb` tem testes** contra um falso `SQLiteDatabase` com o mesmo SQLite em memória, porque o módulo nativo do expo-sqlite não corre no Jest.

## Ideias

(Ideias fora do âmbito da v1 ficam aqui, não no código.)
