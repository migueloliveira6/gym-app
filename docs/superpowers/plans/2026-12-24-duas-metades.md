# Duas metades Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar à app inteira o aspeto "Duas metades", com a navegação em baixo e um registo de séries feito com um toque.

**Architecture:** Primeiro a base partilhada em `src/ui/` (cores, letra, ícones, `Halves`, barra, menu); depois cada ecrã passa a usá-la. As regras novas do treino (que exercício mostrar, que valores sugerir) são funções puras em `src/domain/workoutFlow.ts`, calculadas do que está na base de dados, para o ecrã sobreviver à app ser morta. O store, as migrações e as assinaturas do `PLAN.md` não mudam.

**Tech Stack:** Expo SDK 58, expo-router (`expo-router/ui` para a barra), react-native-svg, expo-font, zustand, jest-expo + @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-12-24-duas-metades-design.md`. Medidas exatas nos ecrãs C1 a C12 da tela de design.

## Global Constraints

- Sem dependências novas e sem migrações. Só se juntam funções de leitura aos repositórios.
- Texto da interface em português europeu. Identificadores, comentários e commits em inglês.
- Área de toque ≥ 48 dp (`hitSlop` completa quando o desenho é menor). Texto ≥ 14 px. Conteúdo com 480 px de largura máxima.
- Cores e contrastes da tabela do design. `#32746D` só preenche formas.
- `showAlert` para confirmações. Nada apaga histórico sem confirmação.
- Cada alteração no treino passa pelo store (grava primeiro na base de dados).
- Nada de rede em runtime, incluindo a letra.
- Ciclo por tarefa: teste a falhar → mínimo → `npm test` e `npx tsc --noEmit` → commit.
- Um teste antigo só muda quando o design mudou o que ele verifica (por exemplo, um botão que passou para o menu ⋯). As verificações na base de dados mantêm-se.

## Review Focus

1. **Mudança de hora e de ano:** os pontos do Início e os meses do Histórico contam dias de Lisboa. Um treino às 00:30 de verão, ou a 1 de janeiro, cai no dia certo. (Tarefa 4)
2. **Corrigir uma série já concluída para um valor inválido** (reps 0, ou peso 0 na barra): não grava e avisa, para não estragar os recordes. (Tarefa 10)
3. **Remover o exercício ou a série que está à vista,** incluindo o último: o ecrã passa para outro ou para "sem séries", sem erro. (Tarefa 10)
4. **Descanso que acaba com a app fechada ou noutro exercício:** ao voltar não aparece um anel a 0:00, e quem mudou de exercício fica onde está. (Tarefa 11)
5. **Rotina com o mesmo exercício duas vezes:** cada bloco tem as suas séries, setas e sugestões. (Tarefa 9)

## Ficheiros

| Ficheiro | Responsabilidade |
|---|---|
| `src/ui/theme.ts` | Cores, espaços, área de toque |
| `src/ui/fonts.ts`, `assets/fonts/` | Os cinco pesos da Figtree e `useAppFonts` |
| `src/ui/Text.tsx` | `Text` da app: tamanho, peso, cor, algarismos tabulares |
| `src/ui/Icon.tsx` | Ícones de traço em SVG |
| `src/ui/Halves.tsx` | As duas metades: fixa, com scroll e com lista. Barra de topo |
| `src/ui/Menu.tsx` | Menu que sobe de baixo |
| `src/ui/controls.tsx` | Botões, chips, stepper, seletor |
| `src/ui/Dock.tsx`, `src/ui/ResumePill.tsx` | Barra em baixo e "Retomar" |
| `src/ui/DotField.tsx`, `RankPentagon.tsx`, `RestRing.tsx`, `LineChart.tsx` | Desenhos |
| `src/ui/ExerciseBrowser.tsx` | Lista, pesquisa e filtros, usados no separador e ao escolher |
| `src/ui/workout/` | `SetPad`, `SetList`, `RestView`, `AllExercises`, `NothingLeft` |
| `src/domain/trainingDays.ts`, `workoutFlow.ts` | Regras novas, puras |

---

### Task 1: Cores, letra, texto e ícones

**Files:** Create `assets/fonts/*` (Regular, Medium, SemiBold, Bold, ExtraBold e `OFL.txt`), `src/ui/fonts.ts`, `src/ui/Text.tsx`, `src/ui/Icon.tsx`. Modify `src/ui/theme.ts`, `app/_layout.tsx`. Test `tests/ui/layout.test.tsx`.

**Interfaces — Produces:**
- `colors`: `sage, sageMuted, sageTrack, sageDot, sageLine, ink, text, textMuted, card, active, activeMuted, line, outline, disabled, fill, danger, dangerOnSage`. Os nomes antigos (`background, surface, surfaceRaised, border, accent`) ficam como sinónimos até à Task 17.
- `useAppFonts(): boolean` — verdadeiro quando carregou **ou falhou**.
- `Text(props: TextProps & { size?: number; weight?: 400|500|600|700|800; color?: string; tabular?: boolean })`
- `Icon({ name: IconName; size?: number; color: string; strokeWidth?: number })`, com `IconName = 'home'|'clock'|'dumbbell'|'trophy'|'gear'|'plus'|'minus'|'check'|'left'|'right'|'search'|'filter'|'list'|'play'|'more'|'undo'`

- [ ] Teste: `if the font fails to load, the app still opens` — com `expo-font` a devolver `[false, new Error('x')]` e `openAppDb` resolvido, aparece o conteúdo da rota. Ver falhar.
- [ ] Implementar. Um ficheiro por peso, com o nome da família por peso (em Android o `fontWeight` não escolhe ficheiros). `StatusBar style="dark"`.
- [ ] `npm test`, `npx tsc --noEmit`, commit `Add the palette, the Figtree font and line icons`.

### Task 2: As duas metades, o menu e os controlos

**Files:** Create `src/ui/Halves.tsx`, `src/ui/Menu.tsx`. Modify `src/ui/controls.tsx`. Test `tests/ui/menu.test.tsx`.

**Interfaces — Produces:**
- `TopBar({ title: ReactNode; back?: boolean; actions?: ReactNode; onBack?: () => void })`, botão `Voltar`.
- `Halves({ bar, top, children, sheetHeight? })` fixa; `HalvesScroll({ bar, top, children, dock?: boolean })`; `HalvesList<T>({ bar, top, dock?, footer?, ...FlatListProps<T> })`. A barra de topo não desliza.
- `Menu({ visible, onClose, sections: { title?: string; items: MenuItem[] }[] })`, `MenuItem = { label: string; hint?: string; danger?: boolean; accessibilityLabel?: string; onPress: () => void }`. Fecha antes de chamar `onPress`; fecha ao tocar fora (`Fechar o menu`) e com o voltar do Android.
- `Button` com `variant: 'primary'|'secondary'|'danger'` em forma de cápsula; `TextButton({ label, onPress, icon?, color? })`; `IconButton({ label, icon: IconName, onPress, color? })`; `Segmented({ label, options, value, onChange })`; `Stepper` em linha, com os mesmos nomes acessíveis de hoje.

- [ ] Testes: `choosing an item closes the menu, then runs it`; `tapping outside closes it without running anything`. Ver falhar.
- [ ] Implementar. `Menu` usa `Modal` transparente; `animationType` é `none` com "reduzir movimento".
- [ ] `npm test`, `tsc`, commit `Add the two-halves layout, the menu and the new controls`.

### Task 3: A barra em baixo

**Files:** Create `src/ui/Dock.tsx`, `src/ui/ResumePill.tsx`. Modify `app/(tabs)/_layout.tsx`. Test `tests/ui/dock.test.tsx`.

**Interfaces — Produces:** `useDockSpace(): number` (altura a deixar livre no fim de uma lista); `ResumePill()` — nada sem treino ativo; botão `Retomar treino` com "Push em curso, 6:40". Relê o store quando o separador ganha foco.

- [ ] Testes: `the dock opens each tab and marks the current one` (papel `tab`, `selected`); `with an active workout every tab offers "Retomar treino"`. Ver falhar.
- [ ] Implementar com `Tabs`, `TabSlot`, `TabList asChild`, `TabTrigger asChild`. A barra esconde-se com o teclado aberto.
- [ ] Ver na web a 375 × 812: barra em baixo, nada tapado. `npm test`, `tsc`, commit `Move the navigation to a dock at the bottom`.

### Task 4: Leituras novas

**Files:** Modify `src/db/repos/history.ts`, `src/domain/dates.ts`. Create `src/domain/trainingDays.ts`. Test `tests/db/history.test.ts`, `tests/domain/trainingDays.test.ts`, `tests/domain/dates.test.ts`.

**Interfaces — Produces:**
- `trainingDays(db, sinceDate: string): Promise<string[]>` — um dia de Lisboa por treino terminado (repete se houver dois).
- `lastDoneByRoutine(db): Promise<Record<string, string>>` — id da rotina → `started_at` do último treino terminado.
- `monthTotals(db): Promise<MonthTotal[]>`, `MonthTotal = { month: string /* YYYY-MM */; workouts: number; volumeKg: number }`, do mais recente para o mais antigo.
- `bestE1rmByExercise(db): Promise<Record<string, number>>`
- `weekGrid(today: string, days: string[], weeks?: number): GridDay[][]`, `GridDay = { date: string; state: 'done'|'rest'|'future'; today: boolean }`, semanas de segunda a domingo, a última é a atual; `gridStart(today, weeks?): string`
- `daysBetween(from: string, to: string): number`; `daysAgoLabel(days: number): string` → `Hoje`, `Ontem`, `Há 6 dias`; `monthName(month: string, currentYear: string): string` → `Dezembro`, `Dezembro 2025`

- [ ] Testes, com os casos do Review Focus 1: treino em `2026-06-15T23:30:00Z` conta a 16 de junho; `2025-12-31T23:30:00Z` conta em dezembro de 2025; a grelha à volta de 29 de março e 25 de outubro de 2026 tem 84 dias seguidos sem repetições; treinos ativos ficam de fora; aquecimentos não contam no volume nem no 1RM. Ver falhar.
- [ ] Implementar. Contas de dias em UTC sobre `YYYY-MM-DD`, nunca com horas locais. Volume e 1RM com `totalVolume`, `isValidSet` e `estimateE1rm`.
- [ ] `npm test`, `tsc`, commit `Add the queries for the new home, history and exercise lists`.

### Task 5: Início

**Files:** Modify `app/(tabs)/index.tsx`. Create `src/ui/DotField.tsx`. Test `tests/ui/home.test.tsx`, `tests/ui/routines.test.tsx`, `tests/ui/workout.test.tsx`, `tests/ui/finishing.test.tsx`.

- [ ] Testes: `counts the workouts of the last 12 weeks` ("2 treinos em 12 semanas"; "1 treino em 12 semanas"; com treinos só antigos, "Nenhum treino em 12 semanas"); `routines longest without training come first, never done last`, com "Há 6 dias, 1 exercício" e "Ainda não feita, 1 exercício"; `on the very first use` ("Hoje é o primeiro dia", "Cria a tua primeira rotina", botões `Nova rotina` e `Treino vazio`). Ver falhar.
- [ ] Implementar segundo C1 e C12. Mantêm-se os nomes `Iniciar X`, `Editar X`, `Nova rotina`, `Treino vazio`, `Definições`. Com treinos feitos mas sem rotinas, mostra os pontos e o convite para criar uma.
- [ ] `npm test`, `tsc`, commit `Redesign the home screen`.

### Task 6: Histórico

**Files:** Modify `app/(tabs)/history.tsx`. Test `tests/ui/history.test.tsx`.

- [ ] Teste: `the top shows the latest month and older months have their own heading` — dois treinos em junho e um em maio de 2026: "Junho", "2 treinos, 900 kg", "Maio", "1 treino, 500 kg". Ver falhar.
- [ ] Implementar segundo C5, com páginas de 30 como hoje. Nome acessível de cada treino igual ao de hoje.
- [ ] `npm test`, `tsc`, commit `Redesign the history tab`.

### Task 7: Exercícios e escolher exercício

**Files:** Create `src/ui/ExerciseBrowser.tsx`. Modify `app/(tabs)/exercises.tsx`, `src/ui/ExercisePicker.tsx`. Test `tests/ui/exercises.test.tsx`, `tests/ui/routines.test.tsx`.

**Interfaces — Produces:** `ExerciseBrowser({ bar, onPick, filters, dock?, showBest? })`. `ExercisePicker` mantém as props atuais.

- [ ] Testes: `each exercise shows its best estimated 1RM`; `the filter button says which filters are on` (`Filtros: Peito, Halteres`); os testes de filtro abrem primeiro `Filtros`. Ver falhar.
- [ ] Implementar segundo C3. No treino, o botão de filtros não aparece, como hoje.
- [ ] `npm test`, `tsc`, commit `Redesign the exercise list and picker`.

### Task 8: Ranks

**Files:** Modify `app/(tabs)/ranks.tsx`. Create `src/ui/RankPentagon.tsx`. Test `tests/ui/ranks.test.tsx`.

- [ ] Testes: o atual, com "1RM 100 kg" e "faltam 40 kg para Platina"; `the pentagon is not drawn while something is missing`. Ver falhar.
- [ ] Implementar segundo C4. O nome acessível do pentágono diz os cinco níveis.
- [ ] `npm test`, `tsc`, commit `Redesign the ranks tab`.

### Task 9: Regras do treino, um exercício de cada vez

**Files:** Create `src/domain/workoutFlow.ts`. Test `tests/domain/workoutFlow.test.ts`.

**Interfaces — Produces** (tipos de `@/db/repos/workouts`):
- `lastCompleted(exercises): { exercise: ActiveExercise; set: ActiveSet } | null`
- `currentExercise(exercises): ActiveExercise | null` — o da última série concluída, se ainda tiver por fazer; se não, o seguinte que tenha, dando a volta; se não houver nenhum, o da última concluída, ou o primeiro.
- `nextSet(exercises): { exercise; set } | null` — a primeira por fazer do exercício atual.
- `setTitle(exercise, setId): string` → `Série 2` ou `Aquecimento`; `workingSets(exercise): { number: number; total: number }` para uma série.
- `suggestion(exercise, set, previous: { weightKg: number; reps: number }[]): { weightKg: number; reps: number } | null`

- [ ] Testes: sem séries feitas → primeiro exercício; a meio de A → A; A acabado → B; B feito antes de A → volta a A; tudo feito → o último mexido; treino vazio → `null`; sugestão = última série de trabalho feita hoje neste bloco, senão a mesma série da última vez, senão `null`; um aquecimento não recebe nem dá sugestões e não desloca a numeração; o mesmo exercício em dois blocos não mistura sugestões. Ver falhar.
- [ ] Implementar. `npm test`, `tsc`, commit `Add the one-exercise-at-a-time workout rules`.

### Task 10: Treino ativo

**Files:** Rewrite `app/workout/[id].tsx`. Create `src/ui/workout/SetPad.tsx`, `SetList.tsx`, `NothingLeft.tsx`. Test `tests/ui/workout.test.tsx`, `tests/ui/ranks.test.tsx`.

**Interfaces — Consumes:** Task 9. O exercício à vista é `escolhido pela pessoa ?? currentExercise(...)`; o ✓ limpa a escolha.

- [ ] Testes que mudam só de caminho: os atuais de ✓, falta de reps e peso, peso corporal, limites, vírgula, adicionar série, terminar.
- [ ] Testes novos: `a repeated set takes one tap` (série 1 a 100 × 5, depois só ✓ na 2 grava 100 × 5); `the first set suggests last time's values`; `− and + change 2.5 kg and 1 rep, never below 0 kg and 1 rep`; `a done set can be corrected from the list`; `a done set refuses 0 reps` (Review Focus 2); `removing the last set shows what to do next` e `removing the exercise in view moves on` (Review Focus 3); `adding an exercise creates its first set`; `a note is written from the menu and shown under the name`. Ver falhar.
- [ ] Implementar segundo C2 e C7. Nomes acessíveis: `kg, série 1, X`, `Reps, série 1, X`, `Concluir série 1, X`, `Desfazer série 1, X`, `Usar anterior, série 1, X`, `Série 1, X` (linha), `Mais peso`, `Menos peso`, `Mais reps`, `Menos reps`, `Exercício anterior`, `Exercício seguinte`, `Opções do exercício`, `Ver o treino todo`, `Terminar treino`.
- [ ] `npm test`, `tsc`, commit `Show the workout one exercise at a time`.

### Task 11: Descanso

**Files:** Create `src/ui/workout/RestView.tsx`, `src/ui/RestRing.tsx`, `src/ui/useRestLeft.ts`. Modify `app/workout/[id].tsx`. Test `tests/ui/workout.test.tsx`.

**Interfaces — Produces:** `useRestLeft(endsAt: number | null): number | null` — segundos que faltam, `null` quando acabou.

- [ ] Testes: os três atuais do descanso; `the rest shows what comes next and what was just done`; `a rest that ended while the app was closed is not shown`; `during a rest you can go to another exercise and stay there when it ends`, com o contador pequeno `Descanso: 1:24` a voltar ao anel (Review Focus 4). Ver falhar.
- [ ] Implementar segundo C2 em descanso. `npm test`, `tsc`, commit `Show the rest as a full screen countdown`.

### Task 12: O treino todo

**Files:** Create `src/ui/workout/AllExercises.tsx`. Modify `app/workout/[id].tsx`. Test `tests/ui/workout.test.tsx`.

- [ ] Testes: `lists every exercise with its done sets and opens the tapped one`; `moves an exercise down from its menu` (ordem na base de dados); `Descartar treino` pede confirmação (atual, agora aqui); o voltar regressa ao exercício. Ver falhar.
- [ ] Implementar segundo C6. `npm test`, `tsc`, commit `Add the whole-workout list`.

### Task 13: Resumo

**Files:** Modify `app/summary.tsx`. Test `tests/ui/ranks.test.tsx`, `tests/ui/workout.test.tsx`.

- [ ] Testes: com subida, "Subiste a" e "Ouro" para o geral, ou "Supino subiu a" e "Ouro"; sem subida e com recordes, "2 recordes"; sem nada, "Pernas terminado". As restantes subidas em "Subidas de rank". Ver falhar.
- [ ] Implementar segundo C11. `npm test`, `tsc`, commit `Redesign the workout summary`.

### Task 14: Detalhe do exercício e do treino

**Files:** Modify `app/exercise/[id].tsx`, `app/history/[id].tsx`, `src/ui/LineChart.tsx`. Test `tests/ui/history.test.tsx`.

- [ ] Testes: os atuais, com `Arquivar exercício`, `Editar` e `Apagar treino` abertos por `Mais opções`. Ver falhar.
- [ ] Implementar segundo C9. Um só ponto no gráfico não dá erro. `npm test`, `tsc`, commit `Redesign the exercise and workout details`.

### Task 15: Editor de rotina

**Files:** Modify `app/routine/[id].tsx`. Test `tests/ui/routines.test.tsx`.

- [ ] Testes: `an exercise opens to change its sets and closes the other one`; os atuais, com remover e apagar pelo menu. Um exercício acabado de juntar fica aberto. Ver falhar.
- [ ] Implementar segundo C8. `npm test`, `tsc`, commit `Redesign the routine editor`.

### Task 16: Definições e novo exercício

**Files:** Modify `app/settings.tsx`, `app/exercise/new.tsx`. Test `tests/ui/ranks.test.tsx`, `tests/ui/backup.test.tsx`, `tests/ui/exercises.test.tsx`.

- [ ] Os testes atuais passam sem alterar o que verificam. Novo: `the bodyweight field starts empty and shows the last weight as a hint`. Ver falhar.
- [ ] Implementar segundo C10. `npm test`, `tsc`, commit `Redesign the settings and the new exercise form`.

### Task 17: Web, sistema e documentação

**Files:** Modify `public/index.html`, `public/manifest.json`, `app.json`, `src/ui/theme.ts`, `DECISIONS.md`, `CLAUDE.md`. Delete `src/ui/Screen.tsx`, `src/ui/SettingsButton.tsx` se já ninguém os usar. Test `tests/web/pwa.test.ts`.

- [ ] Teste: `the page and the manifest use the new palette` — `theme_color` `#9EC5AB`, `background_color` `#011502`, `viewport-fit=cover` e `interactive-widget=resizes-content`. Ver falhar.
- [ ] Implementar, tirar os nomes antigos das cores e confirmar com `grep` que não sobra nenhuma cor escrita à mão fora de `theme.ts` (exceto níveis).
- [ ] Atualizar `DECISIONS.md` (secção "Duas metades": barra própria, letra, primeira série automática, ordem das rotinas, sugestões, 2,5 kg) e a navegação no `CLAUDE.md`. Tirar a ideia já feita da lista.
- [ ] `npm test`, `tsc`, commit `Match the web app and the system bars to the new look`.

## Verificação final

- [ ] `npm test` → 0 falhas. `npx tsc --noEmit` → sem saída.
- [ ] `npx expo export -p android --output-dir <tmp>` e `npm run build:web` → sem erros; `dist/precache.json` contém os cinco ficheiros da Figtree.
- [ ] Na web, a 360 × 640, 390 × 844 e 1280 × 800: criar rotina, treinar, descansar, trocar de exercício, terminar, ver histórico, ranks e definições. Nada tapado, nada cortado, sem erros na consola.
- [ ] Recarregar a página a meio de um descanso mostra a mesma série e a contagem certa.
