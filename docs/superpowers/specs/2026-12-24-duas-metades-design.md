# Design: "Duas metades"

Novo aspeto da app inteira, a partir da proposta C escolhida em 24 dez 2026.
Os desenhos estão na tela de design "Treino: três propostas de design" (privada), nos ecrãs C1 a C12.
Onde os desenhos e este texto não baterem certo, vale o texto.

As decisões marcadas com **(minha)** não vieram de um pedido explícito: são as que convém confirmar.

## Porquê

Três queixas ao usar a versão web no telemóvel:

1. **A navegação está em cima.** Na web, os separadores nativos do expo-router ficam sempre presos ao topo
   (`native-tabs.module.css`: `position: fixed; top: 24px`). Tapam o título e as Definições e cortam "Ranks".
2. **Os botões são grandes demais.** Todos os controlos têm 48 px de altura visível e largura total, e no treino há três empilhados.
3. **Falta carácter.** Pediste mais criatividade e deste uma paleta: `#104F55`, `#32746D`, `#9EC5AB`, `#01200F`, `#011502`.

## Ideia

Cada ecrã divide-se em dois. A metade de cima é sálvia e serve para **ler**: onde estou, como vai.
A de baixo é quase preta, com cantos redondos, e serve para **tocar**. O que se usa a treinar fica ao alcance do polegar.

## Objetivos

- Navegação em baixo e igual em Android e na web.
- Registar uma série com um toque quando o peso e as reps se repetem.
- Botões visualmente mais pequenos, sem perder a área de toque de 48 dp que o plano pede.
- A app continua a fazer tudo o que faz hoje.

## Fora do âmbito

- Alterar a base de dados. Não há migrações nem dados novos: tudo o que é novo no ecrã calcula-se das séries e treinos.
- Tema claro, ícone da app, sons, animações elaboradas, arrastar para reordenar.
- Dependências novas.

## O que seria um falhanço

- Registar uma série passar a exigir mais toques do que hoje.
- Perder dados ou o ponto do treino quando a app é morta a meio.
- Um texto ou botão tapado pela barra, pelo teclado ou pela barra do sistema num telemóvel pequeno.
- Depender da internet para alguma coisa, incluindo a letra.

## Propostas consideradas

| | O que é | A favor | Contra |
|---|---|---|---|
| A · Musgo | A app atual, arrumada, com a paleta nova e a barra em baixo | Menos trabalho e nada para reaprender | Menos carácter |
| B · Discos | Números enormes e discos de musculação como motivo | A mais marcante | Menos espaço para texto, nomes longos sofrem |
| **C · Duas metades** | Ler em cima, tocar em baixo, um exercício de cada vez | A melhor com uma mão | Vê-se menos treino de uma vez. É a que mais muda a app |

**Escolhida por ti: C.** O contra é compensado pelo ecrã "O treino todo".

## Aspeto

### Cores

| Uso | Cor | Contraste |
|---|---|---|
| Metade de cima | `#9EC5AB` | |
| Texto em cima / secundário | `#011502` / `#1D4A3C` | 9,9 / 5,3 |
| Trilhos e linhas em cima | `#7DAC90`, `#74A387` | decorativo |
| Metade de baixo | `#011502` | |
| Texto em baixo / secundário | `#EAF3EC` / `#8FAE9B` | 16,7 / 7,8 |
| Cartões | `#01200F` | |
| Ativo, elevado e barra | `#104F55` (texto secundário `#B7D3C0`) | 8,2 / 5,8 |
| Linhas em baixo / contorno de botões | `#12382B` / `#2A5546` | decorativo |
| Ação principal em baixo | fundo `#9EC5AB`, texto `#011502` | 9,9 |
| Apagar e erros, em baixo / em cima | `#F49A8C` / `#7A1F12` | 8,9 / 5,4 |

- `#32746D` só serve para preencher formas: em texto não tem contraste que chegue.
- As cores dos níveis (bronze, prata, ouro…) mantêm-se e só aparecem na metade escura. Em cima, o nome do nível é escrito a preto-verde.
- A cor nunca é o único sinal: há sempre texto, ícone ou forma.

### Letra e ícones

- **Figtree**, pesos 400 a 800, com os ficheiros e a licença OFL copiados para `assets/fonts/` **(minha)**. Assim funciona sem internet e sem pacote novo, e a web guarda-a com os outros ficheiros. Se não carregar, a app abre com a letra do sistema.
- Números com algarismos tabulares, como hoje. Confirmar que o ficheiro da Figtree os traz; se não trouxer, largura fixa por algarismo nos contadores.
- Texto nunca abaixo de 14 px.
- Ícones de traço desenhados com `react-native-svg`, iguais nas duas plataformas.

### Medidas

- Folha de baixo com cantos de 30 px. Margens laterais de 20 px.
- Área de toque mínima de 48 dp. O desenho pode ser menor, com `hitSlop` a completar.
- Em ecrãs largos, o conteúdo fica numa coluna central de 480 px e as duas cores ocupam toda a largura **(minha)**.
- Barra de estado com ícones escuros, porque o topo passa a claro. `theme-color` da web a condizer.

## Navegação

- Barra flutuante em baixo com Início, Histórico, Exercícios e Ranks. O separador ativo mostra ícone e nome, os outros só o ícone, todos com nome para leitores de ecrã.
- É a mesma barra em Android e na web, feita com `expo-router/ui`, que já vem com o expo-router. Substitui os separadores nativos **também no Android**.
- As listas deixam espaço no fim para a barra não tapar o último item.
- Com um treino em curso, os quatro separadores mostram por cima da barra uma faixa "Push em curso, 6:40 · Retomar" **(minha)**. Hoje só aparece no Início.
- Os ecrãs de detalhe não têm barra. Têm seta de voltar em cima, e o botão de voltar do Android funciona na mesma.

## Ecrãs

### Início (C1, C12)

- Em cima: "34 treinos em 12 semanas" e um ponto por dia, 12 semanas de segunda a domingo, cheio nos dias com treino terminado (data de Lisboa) e com um anel em hoje.
- Em baixo, "Treinar": as rotinas, "Treino vazio" e "+ Rotina". Tocar numa rotina começa-a. O botão ⋯ abre o editor.
- Sem treinos nesse período, o título é "Nenhum treino em 12 semanas". Com um só, "1 treino em 12 semanas".
- Cada rotina diz há quantos dias foi feita: "Hoje", "Ontem", "Há 6 dias" ou "Ainda não feita".
- Ordem **(minha)**: a que está há mais tempo sem ser feita vem primeiro e destacada. As que nunca foram feitas ficam no fim. Hoje a ordem é alfabética.
- Com um treino em curso, as rotinas não se podem começar, como hoje.
- Primeiro uso: "Hoje é o primeiro dia", com "Nova rotina" e "Treino vazio".

### Treino ativo (C2, C7)

Mostra **um exercício de cada vez**.

**Em cima:** voltar, nome e tempo do treino, "Ver o treino todo", "Terminar". Uma barra de progresso com um segmento por exercício. O nome do exercício, a nota se houver, e as séries dele.

**Em baixo:** "Série 2 de 3, da última vez 80 kg × 5", o peso e as reps em grande com − e +, o ✓ redondo e as setas para o exercício anterior e o seguinte.

Regras:

- **− e +** mudam 2,5 kg e 1 rep **(minha)**. O peso não desce de 0 nem as reps de 1. Para outro valor, toca-se no número e escreve-se, com vírgula ou ponto.
- **Valores sugeridos (minha).** Uma série ainda vazia aparece preenchida, num tom apagado, com os valores da última série de trabalho que fizeste neste exercício hoje. Se for a primeira, com os da mesma série da última vez. Se está certo, basta o ✓. Se não, − e + partem desses valores. Uma sugestão só fica gravada com o ✓ ou quando lhe mexes. Sem histórico, as reps são as da rotina e o peso tem de se preencher; sem rotina, fica vazia.
- O ✓ grava o que está no ecrã, com as regras e mensagens de erro atuais. Nos exercícios de peso corporal, o peso pode ficar a 0.
- Tocar em "da última vez" copia esses valores, como hoje.
- Tocar numa série da lista de cima seleciona-a. Numa já feita, corrigem-se os valores ali mesmo e o ✓ passa a "Desfazer".
- O botão ⋯ junta o que hoje são botões soltos. Para a série selecionada: aquecimento ou série normal, remover. Para o exercício: adicionar série, escrever nota, ver histórico e recordes, remover do treino (com confirmação, como hoje).
- Adicionar um exercício cria logo a primeira série **(minha)**. Estava na lista de ideias, e sem isso este ecrã abria vazio.
- **Quando já não há séries por fazer** no treino, a metade de baixo mostra "Adicionar série", "Adicionar exercício" e "Terminar treino". É também o caso normal de um treino vazio.
- **Ao abrir**, mostra o exercício da última série concluída, se ainda tiver séries. Se não, o seguinte que tenha. Isto calcula-se do que está gravado, por isso resiste à app ser morta.

### Descanso (C2 em descanso)

- O ✓ arranca o descanso, como hoje. A metade de cima passa a um anel com a contagem, e a de baixo mostra a série que vem a seguir, a que acabaste de fazer (toca-se para corrigir) e −15, Saltar, +15.
- Se a próxima série é de outro exercício, mostra o nome dele.
- A série que vem a seguir é a próxima por fazer do mesmo exercício e, se não houver, a do exercício seguinte que ainda tenha. Se não houver nenhuma, a metade de baixo mostra logo "Adicionar série", "Adicionar exercício" e "Terminar treino".
- Quando acaba, ou ao saltar, o ecrã passa sozinho para essa série. Se entretanto mudaste de exercício, ficas onde estás.
- **Supersérie (minha).** Durante o descanso pode abrir-se o treino todo e ir para outro exercício. A contagem continua, pequena, no lugar do tempo de treino. Tocar nela volta ao anel.
- Hora de fim gravada, notificação e descanso de 0 s ficam como estão.

### O treino todo (C6)

- Lista dos exercícios com as séries feitas. Tocar num vai para ele. O ⋯ de cada um tem subir, descer e remover.
- "Adicionar exercício" e, em baixo e separado, "Descartar treino", com a confirmação atual.
- Voltar regressa ao exercício onde se estava.

### Resumo (C11)

- Em cima, o mais importante: a subida de rank, se houve. Se não, o número de recordes. Se também não, "Push terminado". Por baixo, duração, volume e séries.
- Em baixo, os recordes, as restantes subidas de rank e "Voltar ao início".
- O número de exercícios deixa de aparecer aqui **(minha)**. No detalhe do treino veem-se os exercícios todos.

### Histórico (C5) e detalhe de um treino

- Em cima, o mês mais recente com treinos, o número de treinos e o volume. Em baixo, os treinos por dia, com um título a separar os meses anteriores, com os mesmos totais. O ano só aparece se não for o atual.
- O detalhe segue o detalhe do exercício (C9): em cima, nome, data, duração, volume e séries. Em baixo, os exercícios e as suas séries. "Editar" e "Apagar treino" passam para o ⋯. As regras de edição e as confirmações não mudam.

### Exercícios (C3), detalhe (C9), novo e escolher

- Em cima, o músculo escolhido, ou "Todos", com o número de exercícios e o + para criar um. Em baixo, a lista com o melhor 1RM estimado de cada um, se houver.
- A pesquisa fica em baixo, por cima da barra. Ao lado, um botão de filtros abre o músculo e o equipamento, e indica quando há filtros ligados.
- Detalhe: o gráfico do 1RM em cima. Em baixo, as melhores marcas e as sessões. "Arquivar exercício" passa para o ⋯.
- Novo exercício: o nome escreve-se em grande em cima. Em baixo, músculo, equipamento e rank, com "Guardar" no topo.
- Escolher exercício, na rotina e no treino, usa a mesma lista e a mesma pesquisa. Os filtros continuam a existir só na rotina, como pediste.

### Ranks (C4)

- Em cima, o nível geral, o progresso até ao seguinte e um pentágono com os cinco exercícios. Em baixo, cada um com o 1RM, o nível e quanto falta.
- Mantêm-se os avisos de peso corporal, tabela ou séries em falta, e a nota de que a tabela é aproximada. Sem peso corporal ou tabela, não se desenha pentágono.

### Definições (C10) e editor de rotina (C8)

- Definições: o peso corporal em cima, com os últimos registos (três à vista, até dez ao deslizar). Em baixo, tabela dos ranks, descanso por defeito e cópia de segurança.
- Editor: o nome escreve-se em grande em cima. Os exercícios são linhas resumidas ("4 × 10, descanso 2:00"). Tocar numa abre-a para mudar séries, reps e descanso, uma de cada vez. O ⋯ de cada uma tem subir, descer e remover. "Apagar rotina" passa para o ⋯ do topo.

## Restrições

- Assinaturas do `PLAN.md`, migrações e regras dos dados não mudam. Podem juntar-se funções de leitura aos repositórios: dias com treino, última vez de cada rotina, totais por mês e melhor 1RM por exercício. O melhor 1RM e o volume usam as regras do domínio, não contas repetidas em SQL.
- Cada alteração no treino grava primeiro na base de dados e só depois no ecrã.
- Os estados vazios, as mensagens de erro e o ecrã "Não foi possível abrir os dados da app" mantêm o texto atual, com o novo aspeto. A exceção é o primeiro uso do Início (C12).
- As confirmações continuam a ser as do sistema, através de `showAlert`.
- Os nomes para leitores de ecrã que os testes usam mantêm-se quando o controlo se mantém (por exemplo, "Concluir série 1, Barbell Squat").
- O treino tem de caber num ecrã de 360 × 640 sem deslizar para chegar ao ✓. Se houver muitas séries, desliza só a lista de cima.
- Com o teclado aberto, o número que se escreve e o ✓ ficam visíveis.
- Os menus e o anel respeitam "reduzir movimento".

## Fica ao critério de quem constrói

- Nomes e divisão dos componentes, a forma exata do menu que sobe de baixo, durações de transição.
- Como reduzir a metade de cima com o teclado aberto.
- Tamanhos de letra entre os desenhados, quando o nome de um exercício não couber.

## Ordem

Cada passo deixa a app a funcionar e com os testes a passar:

1. Base: cores, letra, ícones, as duas metades e **a barra em baixo**. Resolve já a primeira queixa.
2. Separadores: Início, Histórico, Exercícios, Ranks.
3. Treino ativo, descanso, treino todo e resumo.
4. Detalhes, editor de rotina, definições, novo exercício e escolha de exercício.
5. Web: cores do sistema, áreas seguras, letra guardada para uso sem internet. Verificação a 360, 390 e 1280 px de largura.

Ao longo do caminho, atualizar `DECISIONS.md` (separadores nativos trocados, primeira série automática, ordem das rotinas) e a parte da navegação no `CLAUDE.md`.

## Como se sabe que está pronto

- No telemóvel, pela versão web, a barra está em baixo e nada fica tapado.
- Uma série com valores repetidos regista-se com um só toque no ✓.
- Matar a app a meio de um descanso e reabrir mostra a mesma série e a contagem certa.
- `npm test`, `npx tsc --noEmit`, a exportação Android e `npm run build:web` passam.
