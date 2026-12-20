# Treino

App pessoal para registar treinos de ginásio em Android. Funciona sem internet e guarda tudo só no telemóvel.

## Instalar

1. Instala a ferramenta de builds da Expo e entra na tua conta (só da primeira vez):

   ```
   npm install -g eas-cli
   eas login
   ```

2. Gera o APK, a partir da pasta do projeto:

   ```
   eas build -p android --profile preview
   ```

   O build corre nos servidores da Expo e demora uns minutos. No fim aparece um link e um QR code.
3. Abre o link no telemóvel e descarrega o APK. Abre-o e deixa o Android instalar apps desta origem, se ele pedir.
4. Na primeira vez que começas um treino, a app pede para mostrar notificações. Aceita, para seres avisado quando o descanso acabar com o ecrã bloqueado.

## Atualizar sem perder dados

- Instala o APK novo **por cima** do antigo. **Não desinstales a app antes**, e não uses "Limpar dados" nas definições do Android: os dados só existem no telemóvel e seriam apagados.
- O Android só aceita a atualização se o APK novo tiver o mesmo identificador (`com.gymapp.treino`, em `app.json`) e a mesma assinatura do antigo. O EAS guarda a chave de assinatura na tua conta Expo: gera sempre os builds a partir da mesma conta e não apagues as credenciais Android lá guardadas.
- Por precaução, exporta uma cópia de segurança antes de atualizar.

## Cópia de segurança

Em **Definições** (botão no Início ou nos Ranks), na secção "Cópia de segurança":

- **Exportar cópia (JSON):** guarda tudo, incluindo treinos, rotinas, exercícios criados por ti, peso corporal e definições. Abre a janela de partilha do Android: guarda o ficheiro no Google Drive ou em Ficheiros, ou envia-o para ti próprio.
- **Importar cópia:** escolhe um ficheiro exportado antes. A app avisa que **substitui todos os dados** pelos da cópia e só avança se confirmares. Um ficheiro inválido é recusado sem alterar nada.
- **Exportar CSV:** as séries de todos os treinos, para abrir numa folha de cálculo. Não serve para importar.

Para passar os dados para um telemóvel novo: exporta a cópia no antigo, instala a app no novo e importa a cópia lá.

## Desenvolvimento

```
npm install
npx expo start          # abrir no Expo Go
npm test                # testes
npx tsc --noEmit        # verificação de tipos
```

- O plano da app está em `PLAN.md`, e as decisões tomadas durante a implementação em `DECISIONS.md`.
- Os limiares dos ranks afinam-se em `src/domain/standards.ts`.
- O ícone e o splash são gerados por `node scripts/make-icons.js`.
