<div align="center">

<img src="docs/images/logo.webp" alt="orkult" width="320">

# Orkult Clássico

**O Orkut de dezembro de 2008, refeito do zero.**

Deixe um recado, escreva um depoimento, entre na comunidade "I Love Coffee".<br>
Por fora, o visual da época. Por dentro, 15 microsserviços.

[![check](https://github.com/felipolis/orkult-classic/actions/workflows/check.yml/badge.svg)](https://github.com/felipolis/orkult-classic/actions/workflows/check.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Next.js](https://img.shields.io/badge/Next.js-000?logo=nextdotjs)](https://nextjs.org)
[![NestJS](https://img.shields.io/badge/NestJS-e0234e?logo=nestjs&logoColor=white)](https://nestjs.com)
[![Kafka](https://img.shields.io/badge/Kafka-231f20?logo=apachekafka)](https://kafka.apache.org)
[![licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-b5179e)](LICENSE)

**Português** · [English](README.en.md)

<img src="docs/images/home.webp" alt="A página inicial da Alice: amigos, comunidades, um pedido de amizade, eventos e uma conversa aberta no bate-papo" width="900">

</div>

## Por que existe

O Orkut fechou em 2014 e levou junto a página de recados, os depoimentos e as comunidades. Este projeto de estudo refaz tudo como era no fim de 2008, e constrói por trás um sistema como o de uma rede social de verdade.

Cada tela veio de uma [pesquisa sobre a época](docs/research/orkut.md). O que não achamos em fonte nenhuma está marcado como dedução.

## O que tem

|                            |                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| 📝 **Recados**             | Com cores, carinhas, fotos e vídeos. O contador muda sozinho quando chega um novo.         |
| 💬 **Depoimentos**         | O amigo escreve, você aceita, e só então aparece no perfil.                                |
| ⭐ **Fãs e carma**         | Confiável, legal e sexy. Ninguém sabe quem deu o quê.                                      |
| 👥 **Comunidades**         | Fórum, enquetes, eventos, dono e moderadores.                                              |
| 👀 **Visitantes recentes** | Quem passou pelo seu perfil, e quantas visitas ele teve ontem e na semana passada.         |
| 💘 **Paquera**             | Uma lista secreta: se os dois se escolherem, os dois ficam sabendo.                        |
| 📷 **Fotos e vídeos**      | Álbuns, comentários e amigos marcados.                                                     |
| 🟢 **Bate-papo**           | Ao vivo, no canto da tela, aberto de uma página para outra.                                |
| 🎮 **Apps**                | Quatro joguinhos e um [manual](docs/features.md#aplicativos) para quem quiser criar o seu. |

E ainda: mensagens, busca, eventos, denúncias e um painel para a equipe. **[Veja tudo o que dá para fazer »](docs/features.md)**

<table>
<tr>
<td width="50%"><img src="docs/images/profile.webp" alt="O perfil do Ben, com status, carma, fotos, amigos e comunidades"><br><sub>O perfil, com fãs, carma e fotos</sub></td>
<td width="50%"><img src="docs/images/community.webp" alt="A comunidade I Love Coffee, com descrição, fórum, enquetes e membros"><br><sub>Uma comunidade, com fórum e enquetes</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/album.webp" alt="O álbum de um fim de semana na praia"><br><sub>Um álbum de fotos</sub></td>
<td width="50%"><img src="docs/images/event.webp" alt="Um piquenique no Ibirapuera, com mapa e a resposta de cada convidado"><br><sub>Um evento, com mapa e convidados</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/game.webp" alt="Uma partida de Xis ou Bola entre a Alice e o Ben"><br><sub>Xis ou Bola, um dos quatro apps</sub></td>
<td width="50%"><img src="docs/images/topic.webp" alt="Um tópico sobre como cada um toma o café, com quatro respostas"><br><sub>Um tópico do fórum</sub></td>
</tr>
</table>

## Como rodar

Você precisa de [Node 26](https://nodejs.org), [pnpm](https://pnpm.io) e [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto.

```sh
git clone https://github.com/felipolis/orkult-classic.git
cd orkult-classic
pnpm install
pnpm dev
```

Abra **<http://localhost:4700>**. Não precisa criar conta em serviço nenhum nem configurar nada.

> [!NOTE]
> A primeira vez demora: o Docker baixa vários programas, que ocupam cerca de 8,5 GB em disco. Rodando, ele usa uns 5 GB de memória; o ideal é um computador com 16 GB.

### Entre já com amigos

Com o `pnpm dev` no ar, rode em outro terminal:

```sh
pnpm sample-people
```

Ele cria 12 pessoas de mentira, com fotos, amizades, recados, comunidades e conversas. Entre como uma delas:

| Quem                                                       | E-mail              | Senha                       |
| ---------------------------------------------------------- | ------------------- | --------------------------- |
| **Alice**, a melhor para começar                           | `alice@example.com` | `orkult-sample`             |
| **Ben**, para conversar com a Alice                        | `ben@example.com`   | `orkult-sample`             |
| **Lu**, do [painel da equipe](http://admin.localhost:4700) | `lu@example.com`    | `quintal com jabuticabeira` |

O painel também pede o código do telefone da Lu: `pnpm staff-code lu@example.com` mostra qual é.

Quer ver o site cheio? `pnpm sample-crowd` cria mais 300 pessoas em volta da Nina (`nina@example.com`, senha `orkult-sample`).

Prefere criar a sua conta? Nenhum e-mail sai do seu computador: o link para confirmar chega numa caixa de mentira, em <http://localhost:4725>.

<details>
<summary><b>Todos os comandos</b></summary>

| Comando                                             | O que faz                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                                          | sobe o Docker, o site e os serviços, e recarrega quando o código muda (os contratos gRPC pedem reiniciar)                            |
| `pnpm check`                                        | confere estilo, tipos e testes                                                                                                       |
| `pnpm test:e2e`                                     | abre o site no Edge, passando pelo Envoy, e testa como uma pessoa usaria                                                             |
| `pnpm format`                                       | arruma o estilo do código                                                                                                            |
| `pnpm sample-people`                                | cria as pessoas de exemplo (com o `pnpm dev` no ar)                                                                                  |
| `pnpm sample-crowd`                                 | cria mais 300 pessoas em volta de uma só, para ver as telas cheias (com o `pnpm dev` no ar)                                          |
| `pnpm --filter @orkult/staff create-owner <e-mail>` | cria a conta de dono do painel, uma vez só, e mostra o link para escolher a senha e ligar o telefone                                 |
| `pnpm --filter @orkult/staff recover-owner`         | dá um novo acesso ao dono que perdeu a senha ou o telefone                                                                           |
| `pnpm staff-code <e-mail>`                          | diz o código do telefone de alguém da equipe, só neste computador                                                                    |
| `pnpm search:rebuild`                               | refaz os índices da pesquisa a partir dos serviços donos, sem tirá-la do ar (`people`, `communities`, `topics` ou `apps` para só um) |
| `pnpm infra:down`                                   | desliga o Docker, sem apagar os dados                                                                                                |
| `pnpm clean:all`                                    | apaga do disco tudo o que o Orkult baixou, gerou e guardou, **com as contas locais**                                                 |

O `pnpm clean:all` apaga uns 17 GB: as dependências, o que foi compilado, as imagens e o cache de construção do Docker e todos os dados locais. Contas, recados e fotos que você criou não voltam; as pessoas de exemplo, sim, com o `pnpm sample-people`. O código fica, e também as imagens que contêineres de outros projetos usam. Feche antes o `pnpm dev` e o editor. Para voltar, rode `pnpm install` e `pnpm dev`: a primeira vez demora de novo. No Windows, a parte do Docker (uns 12 GB) fica livre dentro do Docker, que a usa de novo, mas o arquivo de disco dele pode não encolher sozinho.

</details>

<details>
<summary><b>Se algo não abrir</b></summary>

- **O site não responde:** veja <http://localhost:4700/api/health>. `{"status":"ok"}` quer dizer que o caminho até o banco funciona.
- **A porta 4701 não abre:** é de propósito. O site só responde ao Envoy, então entre sempre pela 4700.
- **O painel da equipe não abre:** Chrome, Edge e Firefox acham `admin.localhost` sozinhos. Em outro navegador, ponha `127.0.0.1 admin.localhost` no arquivo `hosts`.
- **No Linux:** também precisa ser o Docker Desktop. No Docker comum, o Envoy não alcança o site.
- **Limite de formulários:** o Envoy aceita 120 formulários por minuto de cada endereço. No seu computador ele só conta e não bloqueia, porque todos os testes saem do mesmo endereço: quem desliga o bloqueio é `infra/local/envoy/local-runtime/`. Fora dele, o limite vale.

</details>

## Como funciona por dentro

```mermaid
flowchart TB
  browser(["🌐 navegador"])
  envoy{{"<b>Envoy</b><br/><small>porta de entrada</small>"}}
  web["<b>Site</b><br/><small>Next.js</small>"]
  admin["<b>Painel</b><br/><small>Next.js</small>"]

  subgraph services["15 microsserviços"]
    subgraph people["Pessoas"]
      accounts["<b>Contas</b><br/><small>Postgres</small>"]
      profiles["<b>Perfil</b><br/><small>Postgres · Cassandra</small>"]
      friends["<b>Amigos</b><br/><small>Postgres</small>"]
      accounts ~~~ profiles ~~~ friends
    end
    subgraph talk["Conversas"]
      scraps["<b>Recados</b><br/><small>Cassandra · Postgres</small>"]
      messages["<b>Mensagens</b><br/><small>Cassandra</small>"]
      chat["<b>Chat</b><br/><small>Cassandra · Postgres</small>"]
      scraps ~~~ messages ~~~ chat
    end
    subgraph content["Conteúdo"]
      communities["<b>Comunidades</b><br/><small>Postgres · Cassandra</small>"]
      media["<b>Mídia</b><br/><small>Postgres · Cassandra</small>"]
      events["<b>Eventos</b><br/><small>Postgres</small>"]
      apps["<b>Apps</b><br/><small>Postgres · Cassandra</small>"]
      search["<b>Busca</b><br/><small>OpenSearch</small>"]
      communities ~~~ media ~~~ events ~~~ apps ~~~ search
    end
    subgraph backstage["Bastidores"]
      notifications["<b>Notificações</b><br/><small>Postgres · Cassandra</small>"]
      moderation["<b>Moderação</b><br/><small>Postgres</small>"]
      staff["<b>Equipe</b><br/><small>Postgres</small>"]
      live["<b>Tempo real</b><br/><small>Redis</small>"]
      notifications ~~~ moderation ~~~ staff ~~~ live
    end
  end

  kafka[/"<b>Kafka</b><br/><small>fila de avisos</small>"/]
  redis[("<b>Redis</b><br/><small>cache, limites, presença</small>")]
  files[("<b>SeaweedFS</b><br/><small>fotos</small>")]

  browser --> envoy
  envoy --> web & admin
  web & admin -- gRPC --> services
  services <-- "avisos" --> kafka
  services --> redis & files

  classDef door fill:#b5179e,stroke:#7a0f6a,color:#fff
  classDef page fill:#4a7ebb,stroke:#2f5a8f,color:#fff
  classDef service fill:#e8f1fb,stroke:#7ba3d0,color:#12324f
  classDef store fill:#fff4d6,stroke:#d9a520,color:#4a3600
  classDef group fill:none,stroke:#7ba3d0
  class envoy door
  class web,admin page
  class accounts,profiles,friends,scraps,messages,chat,communities,media,events,apps,search,notifications,moderation,staff,live service
  class kafka,redis,files store
  class services,people,talk,content,backstage group
```

Embaixo do nome de cada serviço está o banco onde ele guarda o que é dele.

O navegador só fala com o **Envoy**, a porta de entrada. Atrás dele, o site monta as páginas e pergunta a cada serviço por gRPC. Cada serviço cuida de uma parte e **tem o próprio banco**: nenhum lê o banco do outro.

Quando algo acontece, o serviço avisa os outros pelo **Kafka**, sem esperar por eles. Um recado novo, por exemplo, vira um e-mail, uma mudança no contador da página aberta e um ponto na lista do bate-papo.

**Nenhum aviso se perde**, mesmo com uma parte fora do ar:

- **Nos serviços de Postgres**, o aviso é gravado na mesma transação do dado, e o Debezium o leva ao Kafka.
- **Nos Recados e nas Mensagens**, que guardam no Cassandra, é o contrário: primeiro o aviso chega ao Kafka, depois o texto é gravado. Se a gravação cair no meio, o próprio serviço a termina lendo o aviso.

**Tudo lá dentro conversa criptografado**, mesmo no seu computador. Cada peça tem um certificado, que funciona como um crachá: diz o nome dela e prova que é uma das nossas.

- **Quem não tem crachá não entra** nos serviços, no Kafka, no Cassandra, no Redis nem no OpenSearch. O Postgres e o SeaweedFS pedem senha, também com a conversa criptografada.
- **Ter crachá não basta:** cada serviço só atende quem está na lista dele, em [`callers.ts`](packages/contracts/src/callers.ts). O Chat, por exemplo, não consegue chamar Contas.
- **Você não cria nada à mão:** o `pnpm dev` faz os certificados na primeira vez e troca os que estão perto de vencer. Eles ficam em `infra/local/identities/`, só no seu computador, fora do Git.

Só o trecho entre o navegador e o Envoy é `http` comum aqui, porque não sai da sua máquina. Num site publicado, ele seria `https`.

| Parte                    | Com o quê                                                          |
| ------------------------ | ------------------------------------------------------------------ |
| Site e painel            | Next.js, React e CSS próprio                                       |
| Serviços                 | TypeScript, NestJS e gRPC                                          |
| Contas, amigos, eventos… | Postgres                                                           |
| Recados, mensagens, chat | Cassandra                                                          |
| Limites, cache, presença | Redis                                                              |
| Avisos entre serviços    | Kafka e Debezium                                                   |
| Busca                    | OpenSearch                                                         |
| Fotos                    | SeaweedFS (S3)                                                     |
| Testes                   | Vitest, com bancos de verdade em contêineres, e Playwright no site |

**Para ver tudo isso acontecendo, abra o passeio animado:** são 74 histórias, como "deixar um recado" ou "o Kafka caiu", contadas passo a passo.

<img src="docs/images/viewer.webp" alt="O passeio animado: o mapa dos serviços acende no caminho de um recado, e um cartão explica cada passo">

```sh
pnpm --filter @orkult/system-viewer dev
```

Ele fica em <http://localhost:4810>. As decisões, com o motivo de cada uma, estão no [plano de construção](docs/roadmap.md) e nos diagramas de [`docs/architecture`](docs/architecture).

<details>
<summary><b>Onde está cada coisa</b></summary>

```text
apps/web/               o site (Next.js), única parte que fala com o navegador
apps/admin/             o painel da equipe (Next.js), em admin.
apps/marble-jar/        o Marble Jar, estúdio dos 4 apps (Astro): a vitrine, os apps e o servidor do Xis ou Bola; como publicar está no README dele
services/accounts/      Contas: e-mail, senha e sessões
services/profiles/      Perfil: dados, foto, quem vê o quê, status, fãs, carma, visitas, paquera e feeds
services/friends/       Amigos: pedidos, amizades, grupos e quem você ignora
services/scraps/        Recados: recados, depoimentos e perguntas aos amigos
services/media/         Mídia: álbuns, fotos, marcações, comentários das fotos e vídeos favoritos
services/communities/   Comunidades: membros, moderadores, fórum, enquetes e eventos
services/search/        Busca: os índices de pessoas, comunidades, tópicos e apps no OpenSearch, e a pesquisa
services/messages/      Mensagens: as mensagens privadas, uma cópia para cada pessoa
services/chat/          Chat: o bate-papo, a presença e a lista do bate-papo
services/events/        Eventos: eventos de pessoa, convidados, respostas e o endereço no mapa
services/live/          Tempo real: avisa as páginas abertas, por Server-Sent Events
services/notifications/ Notificações: atualizações dos amigos, e-mails e as opções de cada um
services/moderation/    Moderação: denúncias, casos, decisões da equipe e o registro delas
services/staff/         Equipe: quem trabalha no Orkult, os papéis, e o login do painel
services/apps/          Apps: os cartões, quem tem cada app, os dados dos apps e a ponte com eles
packages/contracts/     o que os serviços dizem uns aos outros (gRPC e eventos)
packages/app-sdk/       o kit de quem faz um app, orkult.js: o que ele usa para falar com o Orkult de dentro da janela
packages/geocoding/     acha no mapa um endereço ou uma cidade, com as regras do Nominatim
packages/formatting/    transforma o texto digitado em HTML seguro: cores, estilos e carinhas
packages/public-photos/ as fotos que todos veem, de perfis e comunidades, nos dois tamanhos
packages/identity/      quem cada peça é para as outras: o certificado dela e as conexões criptografadas
packages/service-kit/   o que todo serviço repete: início, banco, eventos e saúde
packages/test-kit/      Postgres, Cassandra, Kafka e OpenSearch descartáveis para os testes
packages/ui/            as peças do castro, o layout de 2007 a 2009, refeitas em CSS
packages/tsconfig/      regras de TypeScript
infra/local/            o que roda no seu computador, em Docker: Envoy, Postgres, Cassandra, Redis, Kafka, Debezium, OpenSearch, SeaweedFS e Mailpit
e2e/                    os testes do Orkult inteiro, usado pelo navegador como uma pessoa usaria
docs/                   plano, arquitetura, pesquisa e marca
tools/                  visualizadores da arquitetura, as pessoas de exemplo, quem faz os certificados e a limpeza do disco
```

**Dentro de um serviço.** Todos seguem o mesmo molde, cada um só com as pastas de que precisa (o Tempo real, que é bem pequeno, não usa nenhuma):

```text
src/main.ts             liga o serviço
src/*.controller.ts     as perguntas que ele responde por gRPC
src/<assunto>/          uma pasta por assunto: em Comunidades, fórum, membros, enquetes...
src/clients/            os outros serviços a quem ele pergunta
src/events/             os avisos do Kafka que ele lê ou manda
src/lifecycle/          o que ele limpa sozinho e o que apaga quando alguém sai
migrations/postgres/    os passos que montam as tabelas do Postgres
migrations/cassandra/   os passos que montam as tabelas do Cassandra
tests/                  os testes, com bancos de verdade
.env.development        os endereços no seu computador; fora dele, vêm do ambiente
```

**Dentro do site e do painel.** O `apps/web/src` segue uma das organizações do [guia do Next.js](https://nextjs.org/docs/app/getting-started/project-structure#store-project-files-outside-of-app): a pasta `app` só tem as páginas, e o resto fica fora dela.

```text
app/          os endereços do site: cada pasta é uma página, com o estilo só dela
features/     as peças de cada assunto: recados, comunidades, fotos...
components/   as peças que todo assunto usa: a moldura da página, a caixa de diálogo...
lib/          funções que todo assunto usa: ler um formulário, abrir um mapa, ouvir o Tempo real
server/       a conversa com os serviços, que nunca chega ao navegador
i18n/         os idiomas e o fuso horário (só no site: o painel é só em português)
```

As pastas entre parênteses, como `app/(communities)`, só juntam páginas parecidas: elas não aparecem no endereço. Dentro de um assunto o import é relativo; de um lugar para outro, começa com `@/`.

</details>

## Licença

[MIT](LICENSE): use, copie e mude à vontade, mantendo o aviso de autoria.

Homenagem de fã, sem ligação com o Google nem com o Orkut original. O nome e a marca Orkut são do Google e não fazem parte da licença. Nenhuma conta, foto ou recado daquela época está aqui, e as pessoas das imagens não existem: foram geradas por IA.
