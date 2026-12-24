# Marble Jar

O estúdio inventado dos 4 apps do Orkult: a vitrine, os apps e o servidor do Xis ou Bola.

No computador, o `pnpm dev` do projeto já sobe tudo: o site em <http://127.0.0.1:4703> e o servidor do jogo na porta 4705.

## As pastas

```text
src/apps/         um app por pasta: a página dele (canvas), a caixa no perfil (profile) e o estilo; o servidor do jogo fica em xis-ou-bola/server
src/apps/shared/  o que os apps têm em comum: a ligação com o Orkult, os elementos da tela e a escolha de amigos
src/pages/        os endereços: a vitrine e as duas telas de cada app
src/site/         a vitrine: textos, idiomas, imagens e estilo
public/           o cartão e as figuras de cada app
scripts/          o `pnpm dev` e o que a geração dos arquivos faz a mais
```

Um app novo ganha uma pasta em `src/apps`, uma em `src/pages` e uma em `public`, e entra na lista de `src/site/apps.ts`.

## Publicar

São duas partes: o **site**, só com arquivos prontos, e o **servidor do Xis ou Bola**, um programa em Node que fica ligado. Os dois precisam de HTTPS.

### O site

1. Entre no Orkult com a conta que vai ser a dona dos apps e abra "desenvolvedores". O número que aparece ali é o código dela.
2. Gere os arquivos com estes valores no ambiente:

   | Variável              | O que é                                   | Exemplo                       |
   | --------------------- | ----------------------------------------- | ----------------------------- |
   | `ORKULT_DEVELOPER_ID` | o código da conta dona, posto nos cartões | `1390533383805600519`         |
   | `PUBLIC_ORKULT`       | o endereço do Orkult                      | `https://orkult.example`      |
   | `PUBLIC_GAME_SERVER`  | o endereço do servidor do Xis ou Bola     | `https://jogo.marble.example` |

   ```sh
   pnpm turbo run build --filter=@orkult/marble-jar
   ```

   Se faltar algum, a geração para e diz qual.
3. Ponha a pasta `dist/` em qualquer hospedagem de arquivos.
4. Em "desenvolvedores", envie o endereço de cada cartão, como `https://marble.example/mimos/card.xml`, e espere a equipe aprovar.

### O servidor do Xis ou Bola

```sh
pnpm --filter @orkult/marble-jar start:game
```

| Variável        | O que é                                                         | Exemplo                             |
| --------------- | --------------------------------------------------------------- | ----------------------------------- |
| `SITE_ORIGIN`   | o endereço do site, o único que pode chamar o jogo              | `https://marble.example`            |
| `ORKULT_API`    | a API do Orkult, onde o jogo confere quem joga                  | `https://orkult.example/opensocial` |
| `GAME_HOST`     | quem o alcança: `127.0.0.1` é só o próprio computador, o normal | `0.0.0.0`                           |
| `GAME_PORT`     | a porta                                                         | `4705`                              |
| `GAME_DATABASE` | o arquivo das partidas, num disco que não some ao reiniciar     | `/dados/xis-ou-bola.sqlite`         |

O HTTPS fica por conta da hospedagem, que repassa as chamadas para essa porta.
