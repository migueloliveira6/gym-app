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

## Tarefa 5: Exercícios (dados)

- **Fonte:** `dist/exercises.json` do repositório `yuhonas/free-exercise-db` (licença **Unlicense**, domínio público), copiado a 20 dez. 2026: 897 exercícios. Ficaram só `id`, `name`, `muscleGroup` (o primeiro músculo principal) e `equipment`. Todas as linhas, incluindo alongamentos e cardio, para não escolher dados à mão.
- **Os nomes dos exercícios ficam em inglês**, como vêm na base: traduzi-los seria inventar dados. Os músculos e o equipamento são listas fixas e pequenas, por isso a interface mostra-os em português (Tarefa 6).
- **Exercícios ligados aos ranks:** supino `Barbell_Bench_Press_-_Medium_Grip`, agachamento `Barbell_Squat` (o `Barbell_Full_Squat` é o agachamento profundo), peso morto `Barbell_Deadlift`, press militar `Standing_Military_Press` (em pé; o `Barbell_Shoulder_Press` é sentado) e remada `Bent_Over_Barbell_Row`.
- **A semente só insere o que falta** e nunca altera linhas já existentes, para não desfazer o que o utilizador mudou (arquivar, ligar ou desligar ranks). Se a base já tem pelo menos tantos exercícios da semente como o ficheiro, não faz nada, para o arranque ser rápido.
- **Nome repetido** compara sem distinguir maiúsculas e só com exercícios não arquivados: o nome de um exercício arquivado pode voltar a ser usado. Nome vazio lança `Error('invalid_name')`.
- **A pesquisa ignora maiúsculas e acentos** ("elevacao" encontra "Elevação"), com uma tabela fixa de acentos em `src/domain/text.ts` em vez de `String.normalize`, que depende do suporte Intl do motor JavaScript.
- **IDs:** `src/db/ids.ts` gera UUID v4 com `crypto.getRandomValues` quando existe, senão com `Math.random`. Chega para uma base local de um só utilizador e evita mais uma dependência.

## Tarefa 6: Biblioteca de exercícios (ecrã)

- **Os ecrãs recebem a base de dados por contexto** (`DbProvider` e `useDb()` em `src/db/DbContext.tsx`), para os testes lhes darem uma base em memória.
- **Arranque:** `app/_layout.tsx` chama `openAppDb()` (`src/db/openAppDb.ts`), que abre `gym.db`, liga o modo WAL, migra e semeia uma única vez por arranque, com o splash visível até acabar. Se falhar, mostra uma mensagem de erro em vez de um ecrã em branco.
- **Filtros por músculo e por equipamento** são duas filas de botões (um selecionado de cada vez; tocar outra vez limpa o filtro), com os nomes em português (`src/ui/labels.ts`).
- **O formulário "Novo exercício"** pede nome e músculo principal (obrigatórios), equipamento e rank (opcionais). Guardar volta à lista, que se recarrega ao voltar a ficar visível.
- **Rotas tipadas do Expo desligadas** (`experiments.typedRoutes`): os tipos só se geram ao correr `expo start`, e o `tsc --noEmit` do ciclo de cada tarefa falhava sempre que havia uma rota nova.
- **Testes de UI usam `renderRouter`** do `expo-router/testing-library`, com as rotas reais e a navegação a funcionar. O teste de fumaça passou a usá-lo também, porque os ecrãs precisam de router e base de dados.
- **Componentes partilhados** em `src/ui/controls.tsx` (`Button`, `Chip`, `ChipPicker`), todos com pelo menos 48 dp de altura.

## Tarefa 7: Rotinas

- **Tipos:** `Routine` tem `id`, `name`, `notes`, `createdAt` e `items` (cada um com `id`, `position`, `exerciseName` e os alvos). `RoutineSummary` tem `id`, `name` e `exerciseNames` (os nomes dos exercícios, por ordem), que o Início mostra por baixo do nome.
- **Validação além do plano:** reps alvo entre 1 e 100 (`invalid_target_reps`) e descanso entre 0 e 3600 s (`invalid_rest_seconds`), além das séries entre 1 e 20. Tudo é validado antes de gravar e a gravação é uma transação, por isso uma atualização inválida não deixa a rotina a meio.
- **Rotinas ordenadas por nome** no Início.
- **Editor com botões − / +** para séries (1–20), reps (1–100) e descanso (0–10 min, de 15 em 15 s), em vez de campos de texto: mais rápido com uma mão e sem teclado. Um exercício novo entra com 3 × 10 e 90 s de descanso.
- **O mesmo exercício pode aparecer duas vezes** numa rotina (útil para superséries).
- **Apagar uma rotina pede confirmação** e avisa que os treinos já feitos ficam no histórico.
- **Neste passo, o Início só lista e edita rotinas.** Iniciar um treino tocando numa rotina, e o botão "Treino vazio", chegam na Tarefa 8.
- **Escolher exercícios** usa um ecrã de pesquisa (`src/ui/ExercisePicker.tsx`), que a Tarefa 8 reutiliza no treino ativo.

## Tarefa 8: Treino ativo

- **Descanso por exercício sem coluna nova.** A tabela `workout_exercises` do plano não tem descanso. O treino ativo vai buscá-lo à rotina de onde veio (o mesmo exercício nessa rotina); fora de uma rotina fica `null` e a Tarefa 9 usa o descanso por defeito.
- **Nome de um treino sem rotina: "Treino livre".**
- **"Adicionar série" copia a série imediatamente anterior do mesmo bloco**, mesmo que seja uma série vazia criada pela rotina (0 × 0), como o plano diz. A primeira série de um bloco copia a primeira série válida da última sessão.
- **Regras do ✓:** as reps têm de ser um inteiro de 1 a 100. O peso tem de ser maior que 0, **exceto em exercícios de peso corporal** (equipamento "Peso corporal", como as barras): aí o peso vazio conta como 0. Sem esta exceção não se podiam registar barras, que o plano diz que se registam.
- **Cada valor é gravado enquanto se escreve** (quando é válido), não só ao sair do campo: fechar a app a meio de uma série não perde nada. O ✓ usa os valores que estão no ecrã.
- **Valores absurdos** (mais de 1000 kg, mais de 100 reps, reps com vírgula) não são gravados: o campo fica a vermelho com uma mensagem.
- **Tocar na coluna "Anterior" copia** esse peso e essas reps para a série, para registar mais depressa.
- **Tocar no número da série** abre as opções "Aquecimento" (ou "Série normal") e "Remover série". As séries de aquecimento aparecem com "A" e não contam na numeração.
- **Reordenar exercícios** com os botões ↑ e ↓ (sem arrastar). `reorderExercises` com uma lista que não seja exatamente a dos exercícios do treino lança `Error('invalid_order')`.
- **Nota por exercício** no treino (`updateExerciseNote`, função extra além das do plano). A nota vazia fica `NULL`.
- **Terminar:** além das séries por concluir, saem os exercícios que ficam sem séries. Se não houver nenhuma série concluída, a confirmação avisa que o treino vai ser apagado.
- **`completeSet` recusa uma série sem reps** (`Error('invalid_set')`), além da verificação no ecrã.
- **`WorkoutSummary`** tem duração, volume, séries de trabalho concluídas, número de exercícios e os PRs batidos neste treino (exercício, tipo, peso e reps). As subidas de rank juntam-se na Tarefa 11.
- **O ecrã de resumo** (`app/summary.tsx`) lê o resumo do store e só tem "Voltar ao início".
- **O store relê o treino da base de dados depois de cada gravação** (em vez de alterar o estado à mão), e publica tudo numa só atualização. Assim o que se vê é sempre o que está gravado. Se a gravação falha, o store fica como estava.
- **Limitação conhecida:** `lastPerformance` só devolve séries válidas, como o plano pede, e uma série válida tem peso maior que 0. Por isso os exercícios de peso corporal não mostram "Anterior".

## Tarefa 9: Temporizador de descanso

- **O ✓ arranca o descanso no store** (`completeSet`), não no ecrã. A duração vem do descanso desse exercício na rotina. Fora de uma rotina, usa `settings.rest_default_seconds` e, se ainda não estiver definido, 90 s (o valor muda-se nas Definições, Tarefa 11). Um descanso de 0 s na rotina quer dizer "sem descanso".
- **Qualquer ✓ arranca o descanso, também nas séries de aquecimento.** Um ✓ novo substitui o descanso em curso.
- **Barra de descanso** fixa no fundo do ecrã do treino, ao alcance do polegar: contagem grande, "−15", "+15" e "Saltar". O plano não pedia os botões de ±15 s; tirar 15 s quando falta menos do que isso acaba o descanso. A barra desaparece sozinha no fim.
- **Terminar ou descartar o treino cancela o descanso** e a notificação.
- **Uma só notificação de cada vez.** A app só agenda notificações de descanso, por isso começar outro descanso cancela todas as agendadas (`cancelAllScheduledNotificationsAsync`), em vez de guardar o id da anterior. Isto funciona mesmo depois de a app ter sido morta.
- **A notificação também aparece, e toca, com a app aberta** (`setNotificationHandler`), para quem pousa o telemóvel no banco.
- **Canal Android "Descanso"** com importância alta e vibração. É criado, e a permissão pedida, sempre que se inicia um treino no Início. O Android só mostra o pedido enquanto a pessoa não respondeu. Se recusar, o temporizador continua a funcionar dentro da app. Se as notificações falharem (por exemplo, na web), o descanso fica na mesma gravado.
- **Hora de entrega:** a notificação usa a entrega por defeito do Expo (`bestEffort`, com `setExactAndAllowWhileIdle`). Não pedi a permissão de alarmes exatos, que o Expo Go não deixa declarar. Se em uso real a notificação chegar atrasada, a ideia está na lista abaixo.

## Tarefa 10: Histórico e detalhe do exercício

- **Detalhe de um treino** em `app/history/[id].tsx` (o plano não dava o caminho). Mostra os exercícios e as séries, e tem dois botões, "Editar" e "Apagar treino". Tocar no nome de um exercício abre o detalhe do exercício.
- **Editar um treino antigo** corrige o peso e as reps de cada série, com as mesmas regras do treino ativo, e remove séries. Um exercício que fique sem séries sai do treino (`removeHistorySet`, uma função a mais). Remover uma série e apagar o treino pedem confirmação. O nome do treino e as séries de aquecimento não se editam aqui.
- **Datas** em `src/domain/dates.ts`, sempre na hora de Lisboa: "16 jun 2026" e "16 jun 2026, 00:30", com os meses escritos à mão para não depender do suporte de português do telemóvel.
- **Lista do histórico** em páginas de 30, com mais ao chegar ao fim. Cada cartão mostra o nome, a data e a hora, a duração, o volume, as séries de trabalho e os exercícios.
- **Detalhe do exercício** (`app/exercise/[id].tsx`): abre-se tocando num exercício da biblioteca, no detalhe de um treino ou numa sessão. Mostra:
  - as "Melhores marcas": o peso máximo e o melhor 1RM estimado, cada um com a data em que foi atingido pela primeira vez (`bestMarks`, no domínio). Ao contrário dos PRs, a primeira série conta;
  - o gráfico de linha do melhor e1RM por sessão (`react-native-svg`, já na Stack);
  - as sessões, da mais recente para a mais antiga, só com as séries de trabalho.
- **O rank no detalhe do exercício** fica para a Tarefa 11, que traz o peso corporal e a tabela.
- **Arquivar um exercício** faz-se no detalhe do exercício, com confirmação. Nenhuma tarefa anterior tinha posto este botão na app. O exercício deixa de aparecer na biblioteca e na escolha de exercícios, e o histórico mantém-se.
- **`exerciseHistory` só conta treinos terminados.** O treino em curso fica de fora. O resumo do fim do treino passou a usar esta função, em vez de uma consulta igual escrita à parte.

## Tarefa 11: Peso corporal, definições e ranks

- **Contas dos ranks numa função pura.** `buildRanksView` faz as contas, e `computeRanks(db)` só junta os dados: o último peso corporal, `sex` e as séries de cada exercício com rank. `computeRanks` aceita um segundo argumento opcional, `{ excludeWorkoutId }`, que o resumo usa para calcular os ranks "antes" deste treino.
- **Falta de dados:** sem peso corporal, a resposta é `missing_bodyweight`, mesmo que também falte `sex`. Os dois estados vazios têm o botão "Abrir definições".
- **Exercícios sem dados** têm `e1rm: null` e ficam no nível "Sem rank". Mostram a partir de quantos kg de 1RM se chega a Bronze.
- **Contam todos os exercícios ligados ao mesmo rank**, incluindo os arquivados (o histórico mantém-se).
- **Subidas de rank no resumo:** calculadas ao terminar o treino, comparando sem e com esse treino. A geral aparece primeiro, depois os exercícios. Contam também as passagens de "Sem rank" para Bronze.
- **Definições** (`app/settings.tsx`) abrem-se com o botão "Definições", ao lado do título do Início e dos Ranks (as quatro abas do plano mantêm-se). Têm três secções:
  - peso corporal: regista o de hoje (data de Lisboa) e mostra os últimos 10 registos;
  - tabela dos ranks: "Homens" ou "Mulheres";
  - descanso por defeito: de 0 a 10 min, em passos de 15 s.
  A cópia de segurança junta-se na Tarefa 12.
- **Peso corporal fora de 20–400 kg:** o repositório lança `RangeError` e o ecrã mostra uma mensagem.
- **Rank no detalhe do exercício:** num exercício ligado a um rank aparece "Rank de Supino: Ouro", quando há peso corporal e tabela.
- **Os nomes dos cinco exercícios com rank** passaram para o domínio (`RANKED_NAMES`, em `standards.ts`). `RANKED_LABELS`, da interface, aponta para eles.

## Tarefa 12: Cópia de segurança e CSV

- **Dependências novas:** `expo-sharing`, `expo-document-picker` e `expo-file-system`, todas na lista do CLAUDE.md. O `expo install` juntou o plugin `expo-sharing` ao `app.json`.
- **API de ficheiros do SDK 58:** o plano não a fixava. Usa-se a API nova, com `new File(Paths.cache, nome)` e os métodos `create`, `write` e `text`, e não a API `legacy`. Está em `src/services/backupFiles.ts`, separada de `backup.ts`, que fica só com dados e SQL. Os testes de interface substituem este ficheiro por uma versão falsa.
- **O que vai na cópia:** as 8 tabelas, com as colunas escritas explicitamente, exceto `rest_ends_at`, que diz respeito ao momento e não aos dados. Importar uma cópia cancela também o descanso que estiver a decorrer.
- **O que a importação recusa,** sempre com `invalid_backup` e sem alterar nada:
  - versão diferente de 1, ou uma tabela em falta ou que não é lista;
  - um valor do tipo errado;
  - um peso fora de 0–1000 kg ou reps fora de 0–100, os mesmos limites de quando se escreve;
  - um peso corporal fora de 20–400 kg;
  - qualquer erro da base de dados (referência partida, id repetido): a transação é anulada.
  Primeiro valida-se o ficheiro todo, depois apaga-se e insere-se tudo numa única transação.
- **CSV:**
  - só séries concluídas de treinos terminados (o treino em curso fica de fora);
  - por ordem de treino, depois de exercício, depois de série;
  - data de Lisboa; `set` conta a partir de 1 dentro de cada exercício; `warmup` é 0 ou 1;
  - decimais com ponto, para as folhas de cálculo lerem bem;
  - entre aspas os campos com vírgula, aspas ou quebra de linha, com as aspas duplicadas.
- **Nomes dos ficheiros:** `treino-AAAA-MM-DD.json` e `treino-AAAA-MM-DD.csv`.
- **Escolha do ficheiro a importar:** aceita qualquer tipo (`*/*`), porque um JSON que passou por outra app pode voltar como `text/plain`. Quem decide é o conteúdo.
- **Na interface:**
  - Um ficheiro que nem é JSON é recusado logo, sem pedir confirmação.
  - Um JSON pede confirmação ("Importar cópia?", a avisar que substitui tudo e não se pode desfazer). Só depois se valida e importa.
  - Depois de importar, o treino ativo e o ecrã das Definições voltam a ler os dados.
- **Na web (Tarefa 14):** `Alert.alert` não faz nada, por isso a importação não funciona no browser. A partilha também depende do browser.

## Tarefa 13: Acabamento e APK

- **Ecrã ligado:** usa-se `useKeepAwake` do `expo-keep-awake`, só enquanto o ecrã do treino ativo está aberto. Se saíres para o Início ou para o Histórico a meio de um treino, o ecrã volta a poder apagar-se. Assim gasta-se menos bateria, e o telemóvel continua a bloquear-se quando não estás a registar séries.
- **Botão Voltar:** a navegação já se comportava como o plano pede. Voltar sai do ecrã sem descartar o treino, e o Início mostra "Retomar treino". Fica um teste para isto não se perder. Descartar continua a ser só pelo botão "Descartar", que pede confirmação.
- **Estados vazios com ação:**
  - Sem rotinas: explica o que é uma rotina e mostra o único botão "Nova rotina". O do cabeçalho só aparece quando já há rotinas.
  - Sem histórico: botão "Começar treino", que leva ao Início.
  - Ranks sem peso corporal ou sem tabela: o botão "Abrir definições" (Tarefa 11).
  - Ranks sem séries que contem: explica o que conta e mostra "Começar treino".
- **Mensagens de erro:** todas as que aparecem nos ecrãs já estavam em português, exceto a de quando a base de dados não abre. Essa diz agora o que fazer ("Fecha a app e volta a abri-la. Os teus dados não foram apagados.") e mostra a mensagem técnica à parte, como "Detalhe técnico: …".
- **Ícone e splash:** uma barra com discos, no verde de destaque, sobre o fundo escuro da app.
  - Foram gerados por `scripts/make-icons.js`, em Node puro, sem dependências novas.
  - O ícone adaptativo fica dentro da zona segura de 66dp.
  - A imagem do splash passou para 160dp de largura.
  - O `assets/expo.icon` do iOS ficou como estava: a app é só para Android.
- **Identificador Android:** `com.gymapp.treino`. **Nunca mudar**: um identificador diferente é outra app para o Android, e a nova não veria os dados da antiga.
- **`eas.json`:**
  - o perfil `preview` gera um APK de distribuição interna;
  - o número de versão (`versionCode`) é guardado pelo EAS e sobe sozinho em cada build (`appVersionSource: remote` e `autoIncrement`), por isso um APK novo instala-se sempre por cima do anterior.
- **`expo-doctor`:** passou nos 20 testes, sem problemas.
- **APK:** o `eas-cli` não está instalado nesta máquina, e o build precisa da tua conta Expo e corre nos servidores deles. Os passos ficaram no `README.md`.
- **README.md:** escrito em português, porque é para ti: como instalar, como atualizar sem perder dados, e como fazer e restaurar a cópia de segurança.

## Pedido depois da Tarefa 13: filtros ao adicionar exercícios a uma rotina

- **No editor de rotina,** a janela "Adicionar exercício" tem agora os mesmos filtros da aba Exercícios: uma fila de músculos e outra de equipamento.
  - Os filtros ficam escolhidos entre um exercício adicionado e o seguinte, o que dá jeito para montar uma rotina de um só músculo. A pesquisa escrita limpa-se, como já acontecia.
  - Quando nada corresponde aos filtros, aparece "Nenhum exercício encontrado.".
- **No treino ativo,** a escolha de exercícios ficou sem filtros, porque o pedido foi só para as rotinas. (Mudou a 26-12-2026: agora também os tem.)
- As listas de opções dos filtros (`MUSCLE_OPTIONS`, `EQUIPMENT_OPTIONS`) passaram para `src/ui/labels.ts`, partilhadas pelos dois ecrãs.

## Correção: `expo-sqlite` na web

- **O `expo start` falhava no bundle web** com `Unable to resolve "./wa-sqlite/wa-sqlite.wasm"`. O Android não era afetado. Para funcionar na web, o `expo-sqlite` precisa da configuração de Metro da [documentação do SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#web-setup). O novo `metro.config.js` faz duas coisas: aceita ficheiros `.wasm` como assets e envia os cabeçalhos `Cross-Origin-Embedder-Policy: credentialless` e `Cross-Origin-Opener-Policy: same-origin`, de que o `SharedArrayBuffer` precisa.
- **Para a Tarefa 14:** quando a versão web for publicada (por exemplo, na Vercel), o servidor tem de enviar estes mesmos dois cabeçalhos.
- **Também para a Tarefa 14:** na web, `Alert.alert` não faz nada (o react-native-web não o implementa). Por isso as confirmações (Terminar, Descartar, Apagar rotina) e as opções da série não aparecem no browser. No Android funcionam. A versão web vai precisar de um diálogo próprio.
- **Erro "Requiring unknown module" no servidor de desenvolvimento** depois de acrescentar imports novos: era cache do Metro. Desaparece com `npx expo start --clear`.
- **Ultrapassado pela Tarefa 14:** na web a app passou a usar `sql.js`. Os cabeçalhos COEP/COOP saíram do `metro.config.js` e a Vercel não precisa deles. O `Alert.alert` tem agora uma versão web (`src/ui/alert.web.ts`).

## Tarefa 14: Versão web na Vercel

- **Base de dados na web: `sql.js` com o ficheiro guardado no IndexedDB**, e não o `expo-sqlite` para a web. Razões:
  - os testes do plano correm o `createWebDb` em Node, com `sql.js`;
  - o `expo-sqlite` na web precisa dos cabeçalhos COOP/COEP e de um contexto seguro (foi isso que deu o erro "navigator.storage not available" que viste).
  Não confirmei se o `expo-sqlite` na web já é considerado estável no SDK 58; a escolha não dependeu disso.
  Dependências novas: `sql.js` (pedida no plano) e `@types/sql.js` (só tipos, para desenvolvimento).
- **Como grava:**
  - a base de dados vive em memória;
  - depois de cada escrita fora de uma transação, e uma vez no fim de cada transação, o ficheiro inteiro é gravado no IndexedDB (base `treino`, `files`, chave `gym.db`);
  - as leituras não gravam;
  - o `sql.js` reabre a base de dados para a exportar, o que desliga as chaves estrangeiras. Voltam a ser ligadas logo a seguir, e há um teste para isso.
  As migrações e os repositórios não mudaram, e a suite de migrações corre agora nos dois motores.
- **Diferenças da web, em ficheiros `.web.ts`** (`openAppDb`, `backupFiles`, `alert`, `serviceWorker`), que o Metro só usa na web.
  - O Android usa exatamente os ficheiros de antes, e o bundle Android não tem `sql.js` nem nada da web (verificado no export).
  - Só o temporizador usa `Platform.OS === 'web'`, porque assim dá para o testar: na web, `startRest`, `cancelRest` e a preparação das notificações não chamam o `expo-notifications`. Fica só o contador na app.
- **Confirmações na web:** `showAlert` (`src/ui/alert.ts`) chama o mesmo `Alert.alert` no Android; na web usa as caixas do browser (`window.confirm`). Nos menus com duas ações (as opções da série: aquecimento ou remover) pergunta por cada uma à vez.
- **Ecrã ligado na web:** `useKeepAwake` com `suppressDeactivateWarnings`. Se o browser não tiver wake lock, não dá erro; no Android nada muda.
- **Um separador de cada vez:** cada separador tem a sua cópia em memória, e dois abertos ao mesmo tempo apagariam as alterações um do outro. Por isso usa-se Web Locks: o segundo separador mostra o ecrã de erro, com "A app já está aberta noutro separador". Ao abrir, a app também pede ao browser para não limpar os dados sozinho (`navigator.storage.persist()`).
- **`web.output` passou de `server` para `single`** (uma só página): a Vercel serve ficheiros estáticos e o rewrite manda todos os caminhos para `index.html`.
  - O `public/index.html` é o modelo do HTML, com o manifesto, o fundo escuro e `lang="pt-PT"`.
  - O `app.json` tem o nome, a língua, a descrição e as cores da web.
- **Service worker (`public/sw.js`):**
  - O export divide o código por ecrã. Para todos os ecrãs abrirem sem rede logo depois da primeira visita, o build corre também `scripts/web-precache.js`.
  - Esse script lista os ficheiros de `dist/` em `precache.json` e põe um id de versão no `sw.js`. Por isso o `buildCommand` do `vercel.json` tem um passo a mais do que o plano (também existe `npm run build:web`).
  - Páginas: primeiro a rede, a cópia guardada quando não há rede. Ficheiros em `/_expo/static/`: primeiro a cópia guardada, porque têm um hash no nome.
  - Só se regista no build de produção.
  - Uma versão nova só toma conta quando todas as janelas da app estão fechadas (sem `skipWaiting`). Se tomasse conta logo, apagaria os ficheiros da versão antiga enquanto uma página dela ainda está aberta, e um ecrã ainda não visitado falharia. Encontrado na revisão final.
- **COOP/COEP:** não são precisos com `sql.js`. O `vercel.json` só põe `no-cache` no `sw.js`, para as versões novas chegarem.
- **Ícones da PWA** em `public/` (192, 512 e maskable), gerados pelo `scripts/make-icons.js`.
- **O que foi verificado:**
  - No browser integrado, com o build de produção servido localmente: a app abre sem erros e um treino é criado e terminado (a pergunta "Terminar treino?" apareceu como caixa do browser).
  - A série concluída e o descanso a contar continuam lá depois de recarregar a página.
  - Exportar gera o `treino-AAAA-MM-DD.json`.
- **O que não foi verificado:**
  - O service worker não se regista no browser integrado (erro "An unknown error occurred when fetching the script", com o `sw.js` a responder 200). A lógica dele está coberta por `tests/web/serviceWorker.test.ts`, com caches e rede simulados; os testes falharam quando o `sw.js` foi estragado de propósito.
  - Abrir em modo avião e instalar como PWA: fica por confirmar no Chrome do telemóvel, depois do deploy.
  - Importar uma cópia na web (`<input type="file">`) não foi testado no browser.
- **Deploy:** não foi feito, porque precisa da tua conta Vercel e publica a app. Os passos estão no `README.md`.

## Redesenho: "Duas metades"

O desenho aprovado está em `docs/superpowers/specs/2026-12-24-duas-metades-design.md` e o plano em `docs/superpowers/plans/2026-12-24-duas-metades.md`. A metade de cima (verde-claro) é para ler; a de baixo (quase preta) é para tocar. Não há migrações nem dependências novas.

- **Barra própria em baixo, em vez das tabs nativas** (substitui a decisão da Tarefa 1). Na web, as tabs nativas ficavam em cima. A barra é feita com `expo-router/ui` (`src/ui/Dock.tsx`) e é igual no Android e na web. O `TabSlot` cresce por defeito com o conteúdo, o que punha a pesquisa fora do ecrã na web: no `app/(tabs)/_layout.tsx` está limitado à janela.
- **Letra Figtree** (licença OFL, em `assets/fonts/`), guardada na app para funcionar sem internet. Os ícones são desenhados em `src/ui/Icon.tsx`. O `expo-symbols` fica no `package.json` só porque o `expo-router` o exige.
- **Início:** as rotinas aparecem por ordem de há mais tempo sem serem feitas, e a primeira é a sugerida. "Hoje é o primeiro dia" fica até ao primeiro treino terminado, mesmo que já haja rotinas.
- **Treino ativo, um exercício de cada vez** (regras em `src/domain/workoutFlow.ts`):
  - Mostra o exercício da última série feita, ou o seguinte que tenha séries por fazer. Tudo sai das séries guardadas, por isso é igual depois de fechar a app.
  - Se fores ver outro exercício (setas, lista ou correção), fica nesse até ao próximo ✓. Isto só vive em memória (`chosen`).
  - O peso e as reps sugeridos são os da última série feita hoje ou, na primeira, os da mesma série da última vez. Aparecem mais apagados e só se guardam com ✓ ou quando os mudas. Os aquecimentos não recebem nem dão sugestões.
  - Sem "última vez", as reps sugeridas são as da rotina e o peso fica por preencher ("10 reps" na lista e no descanso). São lidas da rotina, como o descanso, e não ficam copiadas no treino. Se o mesmo exercício está duas vezes na rotina, cada um fica com as suas reps e o seu descanso (antes, os dois usavam o descanso do primeiro).
  - − e + mudam 2,5 kg e 1 rep.
  - Uma série feita pode ser corrigida sem a desfazer. Não aceita 0 reps nem, com pesos, 0 kg.
  - Ao adicionar um exercício, a primeira série é criada logo.
  - Um exercício com tudo feito mostra "Adicionar série" e "Continuar em …", e não um "Desfazer" grande, que convidava a enganos.
- **Descanso em ecrã inteiro.** ✓ e "Saltar" ficam no mesmo sítio, por isso um toque nos 0,6 s a seguir à troca não conta: não regista uma série nem perde o descanso sem querer. O anel é medido pelo descanso previsto para o exercício ou, se for maior, pelo tempo que havia depois de usar +15.
- **O treino todo é uma rota própria** (`app/workout/all.tsx`), para o gesto de voltar do telemóvel regressar ao treino em vez de sair dele.
- **Ranks:** deixou de aparecer "× peso corporal" em cada exercício, como no desenho aprovado.
- **Ações raras no ⋯:** arquivar exercício, editar ou apagar um treino, apagar rotina, mover ou remover exercícios.
- **Editor de rotina:** os exercícios abrem um de cada vez. Ao entrar estão todos fechados; um acabado de juntar fica aberto.
- **Web:** `viewport-fit=cover` leva a cor até às margens do ecrã, e `interactive-widget=resizes-content` faz a página encolher com o teclado do Android. O `hitSlop` não funciona na web, por isso os botões pequenos estão dentro de uma área de toque de 48.
- **Encontrado na revisão final e corrigido:**
  - Uma expressão regular com *lookbehind* impedia a app inteira de abrir no Safari anterior ao 16.4. Um teste procura-as em todo o código.
  - A folha da nota ficava atrás do teclado no Android (`Sheet` com `KeyboardAvoidingView`; por confirmar num telemóvel).
  - Um segundo toque em "Guardar" a meio da gravação criava a rotina duas vezes.
  - Depois de recarregar a página não há ecrã anterior: `goBack` (`src/ui/goBack.ts`) leva então ao início ou à lista certa.

## Melhorias depois do primeiro treino a sério (26-12-2026)

O plano está em `docs/superpowers/plans/2026-12-26-melhorias-do-teste.md`. Não há migrações nem dependências novas.

- **Filtros em todo o lado.** O `ExercisePicker` tem sempre os filtros, também no treino. Substitui a decisão anterior de os deixar só nas rotinas.
- **"Já fizeste" primeiro.** Na aba Exercícios e ao adicionar um exercício, os já feitos em treinos terminados vêm no topo, do mais recente para o mais antigo, com a série mais pesada da última vez. Contam também os de peso corporal; os aquecimentos não.
- **Três divisões por nível** (I, II, III), escolhidas por ti. São 14 degraus: "Sem rank", 4 níveis × 3 e Diamante, sem divisões. As divisões partem em três partes iguais o caminho entre dois limiares do `standards.ts`, que não mudaram: quem era Prata continua Prata. Em `rankUps`, `from` e `to` passaram a ser degraus.
- **Rank em todos os exercícios com peso.**
  - Cada um usa a tabela do levantamento principal mais parecido, multiplicada por um fator (`src/domain/exerciseStandards.ts`). O fator é próprio (`OWN_FACTORS`) ou geral, por músculo e equipamento.
  - **Os fatores são aproximações minhas**, afinadas com tabelas públicas de força; afinam-se nesse ficheiro. Nas máquinas dependem da máquina.
  - Com halteres e kettlebells conta o peso de um só. Os exercícios personalizados usam a tabela dos compostos, a mais exigente.
  - Não têm rank: peso corporal, bandas, cardio, alongamentos e os que não se medem em kg × reps (`NOT_RANKED`).
  - O rank geral continua a ser a média dos cinco principais. "Outros exercícios" não mostra os arquivados.
  - `assets/exercises.json` ganhou `secondaryMuscles`, `mechanic` e `category`, copiados da mesma fonte. São lidos em `src/domain/exerciseInfo.ts` e não vão para a base de dados.
- **Fim do treino:** mostra o rank geral e o de cada exercício feito, com "Subiu de …" ou "Primeiro rank". Os que não têm rank dizem porquê. O ecrã faz as contas quando fica à frente (`workoutRanks`), por isso registar o peso corporal nas definições e voltar mostra logo os ranks. O `lastRankUps` do store deixou de existir. "Voltar ao início" está sempre à vista.
- **Como se faz:**
  - Fotografias do início e do fim em 873 dos 897 exercícios, escolhidas por ti. Vêm da mesma base (`yuhonas/free-exercise-db`, que se declara de domínio público). As figuras da imagem que enviaste são de uma coleção paga e não foram copiadas.
  - Cada ficheiro tem as duas fotografias lado a lado (960 × 320, WebP), 16 MB no total. Foram só reduzidas e recortadas por `scripts/fetch-exercise-photos.js`, que usa o `sharp` instalado à parte.
  - O mapa dos músculos usa os desenhos do `react-native-body-highlighter` (MIT, com a licença em `src/ui/bodyShapes.ts`). Foram copiados só os desenhos, para não juntar uma dependência. O principal fica a vermelho e os que ajudam num vermelho mais escuro.
  - Vê-se na página do exercício e, no treino, em ⋯ → "Como se faz", sem sair do treino. As listas têm uma miniatura.
- **Fotografias sem internet na web:** ficam fora da instalação (3 MB). Depois de a app estar guardada, o service worker vai buscá-las quatro de cada vez para uma cache própria (`treino-photos`), que as versões novas mantêm. O que falhar tenta-se na vez seguinte.
- **Barra de baixo:** a 360 px, no separador Exercícios, o ícone dos Ranks saía da barra. Os outros separadores dividem agora o espaço que sobra.
- **O que foi verificado:**
  - No browser integrado, a 360 × 640 e 390 × 844: treino vazio, filtros, "Como se faz", fim do treino, ranks, página de um exercício (com e sem fotografias) e listas.
  - Num Chrome à parte, com o build de produção: as 873 fotografias ficaram guardadas e, com o servidor desligado, a app e as fotografias abriram.
- **O que não foi verificado:** num telemóvel a sério, e a app Android a correr (só o bundle compila).

## Tarefa 15: Treinador (27-12-2026)

O pedido está resumido aqui; as regras e os números estão em `docs/treinador.md`, uma página para afinar sem ler o código.

- **Exceção ao âmbito: nutrição.** O `PLAN.md` exclui-a. Passa a existir, só nesta secção.
- **TypeScript.** É a única linguagem que corre igual no Android, na web e nos testes, sem rede e sem dependências novas. Python obrigaria a um servidor ou a um interpretador dentro da app.
- **Escolhido por ti:** a entrada é um cartão no Início, por baixo das rotinas, com o número de sugestões da semana; e os pesos do Treinador aparecem já preenchidos no treino.
- **Dados.** Migração 2, tabela `coach_plans`. O backup continua na versão 1: uma cópia antiga, sem a tabela, importa-se com zero planos.
- **As respostas** não têm tabela própria: são as do último plano (`inputs_json`). A experiência sugerida sai do rank geral (até Bronze iniciante, Prata intermédio, Ouro ou mais avançado) e os dias da média das últimas 4 semanas.
- **Sexo e peso são obrigatórios.** Sem eles não há contas; o questionário diz o que falta e abre as definições.
- **Um plano muda no sítio** ao aceitar pesos ou calorias e ao variar exercícios. Só o questionário e "passar para menos dias" criam um plano novo; o anterior fica em "Planos anteriores", só para ler.
- **Pesos no treino.** Só nas rotinas do plano, e só até o exercício voltar a ser feito: depois manda outra vez o que levantaste. Nada se grava sem ✓. As reps sugeridas são o topo da zona.
- **Rotinas.** As de um plano anterior nunca são apagadas nem alteradas. As novas levam então um número ("Treinador 2: Dia A · Superior"). No Início, os dias do plano ainda não feitos vêm primeiro, para o Dia B aparecer depois do Dia A; as outras rotinas nunca feitas continuam no fim.
- **Separador "Semana".** As sugestões ficam ao lado de Treino e Nutrição, porque seis cartões por cima empurravam o plano para fora do ecrã. O cartão do Início abre logo esse separador quando há sugestões.
- **Rejeitar também conta:** rejeitar um peso fixa o atual e só volta a sugerir com 2 treinos novos, para não insistir.
- **Exercícios por vaga** (`slots.ts`), por ordem:
  - Agachamento, dobradiça de anca, empurrar e puxar na horizontal e por cima da cabeça: primeiro o exercício com barra ou máquina que deixa subir o peso aos poucos, que é o que a progressão dupla precisa, e onde já há 1RM e rank. Depois halteres e máquinas mais estáveis, que servem quando se poupa uma zona.
  - Inclinado e uma perna: primeiro halteres, para variar do dia da barra.
  - Isolamentos: primeiro cabo ou máquina, fáceis de carregar já cansado.
  - Peso corporal: só entra num ginásio nas elevações e nos abdominais. Os que não têm peso para subir têm a sua zona de reps (agachamentos 15 a 25, elevações 4 a 8).
  - **As zonas que cada exercício carrega são uma classificação minha**, pelo movimento. Não são da base de exercícios nem conselho médico.
  - Ficaram de fora as flexões em pino, difíceis demais para uma sugestão automática. Por isso, só com peso corporal não há exercício próprio para ombros, bíceps e gémeos, e o plano di-lo.
  - Em casa com halteres não se assume banco nem barra.
- **Semana de corpo inteiro como recurso.** Só com peso corporal, um dia "Puxar" ficaria com um exercício. Quando um dia da divisão tem menos de 3 vagas possíveis, todos passam a corpo inteiro e o plano explica porquê.
- **Alimentos** (`assets/foods.json`, 77):
  - Valores por 100 g copiados da USDA FoodData Central, SR Legacy (versão de abril de 2018, descarregada a 27-12-2026 de `fdc.nal.usda.gov`). São de domínio público (CC0 1.0). Citação pedida: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019. fdc.nal.usda.gov.
  - Cada alimento guarda o `fdcId`, para se poder conferir. São médias americanas: uma marca portuguesa pode ser diferente.
  - Os nomes em português, as etiquetas (vegano, lactose, glúten) e a porção máxima são meus. Com restrição de lactose ou glúten, o plano lembra que se deve ver o rótulo.
- **Proteína a perder gordura:** 2 g por kg e não 2,2. Com 2,2, algumas dietas muito restritas não fechavam as contas.
- **O que foi verificado:**
  - Testes, incluindo todas as combinações de equipamento, zonas a evitar e dias, e as dietas em várias calorias e números de refeições.
  - No browser, a 360 × 640 e 390 × 844, com um mês de treinos de exemplo: questionário, plano, rotinas, treino com os pesos do Treinador, sugestões e planos anteriores.
  - Num Chrome à parte, com o build de produção e o servidor desligado: do questionário às rotinas, num telemóvel sem dados. O plano apareceu em 49 ms.
  - O bundle Android compila.
- **O que não foi verificado:** num telemóvel a sério, e a app Android a correr. As regras seguem valores comuns em guias de treino e nutrição, mas nenhum profissional as reviu.

## Ideias

(Ideias fora do âmbito da v1 ficam aqui, não no código.)

- Mostrar "Anterior" também nos exercícios de peso corporal (séries com 0 kg).
- Alarmes exatos para a notificação de descanso (`delivery: 'alarmClock'` e a permissão `USE_EXACT_ALARM`, numa development build), se a entrega por defeito chegar atrasada.
- Ícone da app, ícone adaptativo e imagem de arranque com as cores novas (`scripts/make-icons.js`). Ficou fora do âmbito do redesenho.
- Avisar antes de sair do editor de rotina com alterações por guardar (hoje perdem-se, como sempre foi).
- No Safari do iPhone, o teclado tapa os campos no fundo do ecrã em vez de empurrar a página: usar o `visualViewport`. Não dá para testar aqui.
- Dar rank às elevações e fundos com peso extra, somando o peso corporal.
- Instruções escritas de cada exercício. A fonte só as tem em inglês.
- Treinador: subir repetições nos exercícios só com o corpo (hoje as sugestões são só de peso).
- Treinador: "Variar refeições", como já há para os exercícios.
- Treinador: mostrar as séries por músculo de cada semana.
