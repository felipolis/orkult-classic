# Plano de desenvolvimento do Orkult

O Orkult é construído em **15 etapas, uma de cada vez**. Cada etapa termina com algo que dá para abrir e usar no navegador. A seguinte só começa quando a anterior está pronta.

As decisões estão em [`docs/architecture`](architecture) e a pesquisa em [`docs/research`](research). Este arquivo diz só **a ordem** e **o que precisa funcionar**.

## Visão geral

| Bloco                         | Etapa                       | No fim dela, dá para…                                         | Situação |
| ----------------------------- | --------------------------- | ------------------------------------------------------------- | -------- |
| **1 · O primeiro Orkut**      | 1. Base                     | subir tudo com um comando e ver a tela de login de 2008       | pronta   |
|                               | 2. Conta e login            | criar a conta, confirmar o e-mail, entrar e recuperar a senha | pronta   |
|                               | 3. Perfil e amigos          | montar um perfil simples, visitar outros e fazer amigos       | pronta   |
|                               | 4. Recados                  | trocar recados e ver o contador mudar na hora                 | pronta   |
| **2 · A vida social**         | 5. Perfil completo          | virar fã, dar carma, escrever depoimento e ver quem visitou   | pronta   |
|                               | 6. Fotos e vídeos           | criar álbuns, marcar amigos e comentar                        | pronta   |
|                               | 7. Atualizações             | abrir a home e ver o que os amigos fizeram                    | pronta   |
|                               | 8. Comunidades              | criar, participar, usar o fórum e votar em enquetes           | pronta   |
| **3 · Encontrar e conversar** | 9. Busca                    | achar pessoas, comunidades e tópicos                          | pronta   |
|                               | 10. Mensagens               | mandar mensagem privada para uma pessoa, grupo ou comunidade  | pronta   |
|                               | 11. Bate-papo               | conversar ao vivo no canto da tela                            | pronta   |
|                               | 12. Eventos                 | marcar um evento com mapa e convidar amigos                   | pronta   |
| **4 · Fechar o Orkut**        | 13. Moderação e privacidade | denunciar, moderar num painel e excluir a conta               | pronta   |
|                               | 14. Apps                    | adicionar e usar os 4 apps do Marble Jar                      | pronta   |
|                               | 15. Acabamento              | revisar o site inteiro e publicar no GitHub                   | a fazer  |

## Regras de toda etapa

1. **Só entra o que a etapa usa.** Um banco ou serviço novo aparece quando a primeira tela precisa dele.
2. **Nada de botão que não leva a lugar nenhum.** Um item de menu aparece quando a página dele existe. As denúncias, por exemplo, entram na etapa 13. Única exceção: a tela de login e o rodapé mostram desde já os links de 2008, e os que ainda não têm página abrem "Página não encontrada".
3. **Referência antes da tela.** A tela é comparada com a captura da época. Se não houver captura, primeiro procuramos de novo. Se continuar sem, ela é montada com as peças confirmadas e marcada como inferida na pesquisa.
4. **Imagens nossas.** Nenhum arquivo do Google entra no repositório.
5. **Todo serviço nasce com:**
   - banco próprio e contrato gRPC;
   - avisos sem perda: outbox no Postgres, ou fila primeiro na Cassandra;
   - o código que apaga os dados de quem excluir a conta, mesmo que o botão só chegue na etapa 13.

   O serviço Contas da etapa 1 é só o molde: os avisos e a exclusão entram nele na etapa 2, com os primeiros dados.

6. **Fluxos que passam por um serviço futuro** funcionam sem aquela parte. Ela é ligada na etapa do serviço, que também preenche o que já existia (contadores e índice têm job para isso).
7. **Duas línguas.** Todo texto da tela entra em português e em inglês (`apps/web/messages`). Código e endereços ficam em inglês, como no Orkut (`/About.aspx`).
8. **Pessoas de exemplo.** Um comando cria gente fictícia com amizades e conteúdo. Cada etapa acrescenta os dados dela.

### Quando uma etapa está pronta

- o roteiro "dá para…" funciona no navegador, do começo ao fim, com duas pessoas;
- os fluxos da etapa no visualizador batem com o código, e o que mudou foi corrigido nos dois;
- há testes do caminho normal, de erro e de **pedidos simultâneos** em limites, contadores e códigos;
- cada tela foi vista de perto, em todos os estados, ao lado da referência;
- uma revisão independente procurou falhas de concorrência, de segurança e código repetido, e o que ela achou foi corrigido;
- não sobrou código morto, e o README diz o que já funciona.

---

## Bloco 1 · O primeiro Orkut

### 1. Base

**Entrega:** um comando sobe tudo, e o navegador mostra a tela de login de 2008. O formulário ainda não entra.

- Repositório git, monorepo (pnpm + Turborepo), regras de código e verificação automática.
- Docker: Envoy e Postgres. A porta de entrada já é o Envoy.
- Site em Next.js com as peças do layout castro: cabeçalho, molduras, links, rodapé. Os botões do castro entram na primeira tela que usar um.
- Logo e ícones do Orkult refeitos por nós, só os que a etapa usa.
- Serviço Contas vazio, em NestJS, respondendo por gRPC. Ele serve de molde para os outros.

**Prova do caminho:** navegador → Envoy → site → Contas → Postgres e volta.

Pastas propostas:

```text
orkult/
├─ apps/
│  └─ web/            site (Next.js) e API para os serviços
├─ services/
│  └─ accounts/       um serviço por pasta, 15 no fim
├─ packages/
│  ├─ contracts/      contratos gRPC e formato dos eventos
│  ├─ service-kit/    o que todo serviço NestJS repete
│  ├─ ui/             peças visuais do layout castro
│  └─ tsconfig/       regras de TypeScript (as de estilo ficam no biome.json da raiz)
├─ infra/
│  └─ local/          Docker Compose e configuração do Envoy, para o seu computador
├─ e2e/               testes do Orkult inteiro, pelo navegador
├─ docs/              arquitetura, pesquisa e este plano
└─ tools/             visualizadores
```

### 2. Conta e login

**Entrega:** criar a conta, confirmar pelo e-mail, entrar, sair e recuperar a senha.

- **Serviços:** Contas; Notificações (só o envio de e-mails).
- **Peças novas:** Kafka, Debezium, Redis, Mailpit.
- **Fluxos:** `create-account`, `log-in`, `recover-password`, `email-no-duplicate`.

**Telas sem captura:** criar conta, confirmar, recuperar e trocar a senha eram páginas do Google. As nossas usam as peças de formulário do castro, medidas na janela de convidar pessoas. Só a moldura é da época; os textos são nossos.

O Contas já sabe excluir uma conta e avisar os outros serviços. A tela e a conferência das 48 horas são da etapa 13.

É aqui que o aviso sem perda (outbox + Debezium) nasce e é testado. O idioma escolhido passa a ficar guardado na conta, e os e-mails saem nele.

### 3. Perfil e amigos

**Entrega:** perfil com foto e dados básicos, visita ao perfil dos outros, pedido de amizade e aceite.

- **Serviços:** Perfil (criar, aba geral, foto e chave de privacidade por campo); Amigos (inteiro); Notificações (avisos da home).
- **Peças novas:** SeaweedFS.
- **Fluxos:** `view-profile`, `add-friend`, `view-friends`, `friend-groups`, `ignore-user`, `undo-friendship`, `site-notice`.

Ainda não há busca. Para achar gente, há as pessoas de exemplo, os amigos dos amigos e o convite por e-mail.

### 4. Recados

**Entrega:** deixar, responder, formatar e apagar recados. O contador muda na hora, sem recarregar.

- **Serviços:** Recados (menos depoimentos); Tempo real (inteiro).
- **Peças novas:** Cassandra.
- **Fluxos:** `send-scrap`, `reply-scrap`, `delete-scraps`, `kafka-down`, `sse-reconnect`, `consumer-catch-up`.

**Primeiro marco: já é um Orkut.** Duas pessoas criam conta, ficam amigas e trocam recados. Todas as peças difíceis, menos a busca, já estão provadas.

**Ficou para depois:** "adicionar foto" ao recado vai para a etapa 6, junto com as fotos. "alterar configurações" (quem pode deixar recados) e "denunciar spam" vão para a etapa 13.

---

## Bloco 2 · A vida social

### 5. Perfil completo e depoimentos

**Entrega:** as cinco abas do perfil, status, fãs, carma, visitantes, depoimentos, paquera e feeds.

- **Serviços:** Perfil (o resto); Recados (depoimentos).
- **Fluxos:** `edit-profile`, `set-status`, `rate-friend`, `daily-visitors`, `write-testimonial`.

**Pesquisar antes:** as abas do "editar perfil" quase não têm captura.

**Ficou para depois:** o status e o resto entram nas atualizações dos amigos na etapa 7. Os contadores de fotos e vídeos vêm com a etapa 6. "Ocultar minhas visitas" vai para as configurações, na etapa 13. "ignorar" continua numa linha própria da coluna, como desde a etapa 3, e não dentro do "mais »".

**Sem fonte da época, deduzido:** os rótulos em português das abas e da paquera, as frases prontas de cantada (só uma é oficial), o limite de 200 caracteres e de uma cantada por dia, o par de paquera avisado uma vez só, o layout das páginas de feeds, quantos itens de cada feed aparecem (10) e ficam guardados (50), e as 20 tentativas de adicionar feed por dia.

### 6. Fotos e vídeos

**Entrega:** álbuns com privacidade, envio de várias fotos, marcações, comentários, vídeos favoritos do YouTube e o "adicionar foto" dos recados.

- **Serviços:** Mídia.
- **Fluxos:** `upload-photos`, `share-album`, `tag-friend`, `comment-photo`, `add-youtube-video`, `scrap-photo`.

**Decidido ao construir:** a foto de um recado vai para um álbum automático, "Fotos dos recados", que todos veem, com o título do site e sem edição (como o Picasa fazia em 2008); o recado guarda só o id da foto. Os contadores e as fotos e vídeos recentes do perfil vêm do Mídia na hora, sem cópia no Perfil. Só o dono e os amigos dele comentam. O e-mail de marcação só sai se a pessoa marcada pode ver a foto. Os grupos escolhidos num álbum viram a lista de amigos daquele momento.

**Ficou para depois:** as atualizações dos amigos ("fotos novas", "vídeo adicionado") na etapa 7. O filtro de fotos inseguras e a opção de não aparecer em "fotos comigo" vão para a etapa 13.

**Sem fonte da época, deduzido:** os limites de tamanho do título, da descrição, da legenda e do comentário, as fotos por envio (20 aqui; 100 desde a etapa 15, como a contagem do enviador de 2008), os 200 envios por hora, o máximo de 100 vídeos, os 20 endereços por convite de álbum e o layout das páginas de compartilhar e de vídeos.

### 7. Atualizações dos amigos

**Entrega:** a home mostra o que os amigos fizeram, os aniversários e os avisos. As opções de e-mail passam a valer.

- **Serviços:** Notificações (o resto).
- **Fluxos:** `friend-update-fanout`, `open-home-updates`, `email-limit`.

Vem depois de perfil e fotos porque precisa ter o que mostrar.

**Decidido ao construir:** viram atualização as fotos novas (as de um álbum dentro de uma hora são uma só), o vídeo favorito, os campos do perfil que mudaram, o status novo e o depoimento aceito. Amizades novas não entram. Cada amigo que pode ver ganha uma cópia, que vale 30 dias. O que foi apagado, oculto ou deixou de ser amigo some na leitura, sem mexer nas cópias. A home mostra as das últimas 24 horas; a página "atualizações", as dos últimos 30 dias. A escolha do grupo e as duas opções de esconder ficam nas Notificações. O limite de um e-mail por hora vale para cada tipo, e o link do rodapé só desliga o tipo depois de um clique no botão, porque programas que conferem links abrem o endereço sozinhos.

**Sem fonte da época, deduzido:** o layout da caixa, da página "atualizações" e de "minhas atualizações"; as 24 horas da home; os 30 dias de duração; os 30 dias à frente dos próximos aniversários e as 4 pessoas mostradas; o texto da página de descadastro.

### 8. Comunidades

**Entrega:** criar e participar de comunidades, com fórum, enquetes, eventos da comunidade, moderadores e transferência de dono.

- **Serviços:** Comunidades.
- **Fluxos:** `create-community`, `join-community`, `reply-topic`, `vote-poll`, `transfer-ownership`.

**Pesquisar antes:** a página da comunidade e o fórum quase não têm captura.

**Decidido ao construir:** as páginas de comunidade pedem login. A foto da comunidade fica num bucket público, como a do perfil, e tem até 500 KB. Os amigos não veem "entrou na comunidade" nas atualizações. Os avisos da página inicial (transferência e pedidos para participar) vêm direto das Comunidades. O único evento é o pedido de validação, que as Notificações transformam em e-mail; o link abre uma página com um botão, e só o clique faz entrar. O limite de 20 comunidades criadas por dia fica no Postgres; o de 10 escritas por minuto (tópicos, respostas, enquetes e eventos), no Redis. As comunidades em comum são calculadas na hora, sem cache.

**Ficou para depois:** a busca de comunidades e tópicos (etapa 9), a mensagem para todos os membros (etapa 10) e a denúncia de spam e abuso (etapa 13). A página de comunidade para quem não entrou no site veio na etapa 15.

**Sem fonte da época, deduzido:** os limites de tamanho do nome, da descrição, do título e das mensagens; as 20 comunidades por dia; as 10 escritas por minuto; o máximo de 1.000 comunidades por pessoa; as 24 horas do link de validação; a lista das 17 categorias que nenhum texto da época cita; o lugar do botão "participar" e o layout das páginas de membros, pedidos, transferências, enquetes e eventos.

**Segundo marco: o coração do Orkut está de pé.**

---

## Bloco 3 · Encontrar e conversar

### 9. Busca

**Entrega:** pesquisar pessoas, comunidades e tópicos, com filtros, "perto de você" e "você quis dizer".

- **Serviços:** Busca.
- **Peças novas:** OpenSearch.
- **Fluxos:** `search-people`, `search-all-tabs`, `index-profile-change`, `rebuild-index`, `search-down`.

**Decidido ao construir:** a Busca nunca lê o banco de outro serviço. O Perfil manda, a cada mudança, o perfil inteiro com só o que a pessoa mostra para todos, e as Comunidades mandam comunidades e tópicos. Cada cópia leva um número de uma sequência do Postgres, e o OpenSearch recusa a que chega atrasada. O que foi apagado vira uma lápide no índice, que nenhuma cópia velha desfaz. Os índices ficam atrás de apelidos: `pnpm search:rebuild` monta um novo ao lado, lendo dos serviços donos, enquanto os eventos gravam nos dois, e troca o apelido de uma vez; a Busca faz o mesmo sozinha se um apelido sumir. O índice novo herda as lápides do velho, e uma trava no OpenSearch deixa uma reconstrução por vez. Quando uma comunidade fecha ou abre o fórum, as Comunidades reanunciam todos os tópicos dela com versões novas, na mesma transação. As pessoas: as 192 que mais combinam passam pelo Amigos, que põe amigos e amigos de amigos na frente; morar na mesma cidade, estado ou país (o que quem pesquisa mostra para todos) soma pontos. Em "todos os resultados", as pessoas vêm primeiro só se houver um conhecido entre elas; senão comunidades, pessoas e, por fim, tópicos, numa lista só. Comunidades ganham um bônus suave pelo número de membros, recontado a cada 10 minutos, e tópicos pela conversa recente. Tópicos de comunidades em que só membros veem o fórum nunca aparecem. Qualquer filtro deixa os tópicos de fora; um filtro de pessoa deixa as comunidades de fora, e a categoria, as pessoas. O idioma é um filtro à direita, não vem ligado. Nomes e fotos vêm na hora do Perfil e das Comunidades. Com a Busca fora, só a caixa de resultados avisa.

**Ficou para depois:** o link do filtro de segurança (etapa 13) e a pesquisa de apps (etapa 14). A "publicidade" da página de 2008 não entra: o Orkult não tem anúncios.

**Sem fonte da época, deduzido:** os campos de "refinar os resultados" e o layout dele; a ordem da aba "todos os resultados"; as 192 pessoas reordenadas pelos amigos; os pesos de lugar, membros e conversa recente; o limite de 100 letras na pesquisa; as idades de 18 a 99; o "Você quis dizer" só abaixo de 3 resultados; os ícones de "filtrar por tipo"; o texto da busca fora do ar.

### 10. Mensagens

**Entrega:** mensagem privada para uma pessoa, um grupo de amigos ou uma comunidade, com entrada, enviadas e lixeira.

- **Serviços:** Mensagens.
- **Fluxos:** `send-message`, `send-to-group`, `community-message`, `trash-message`.

**Decidido ao construir:** o envio vai para o Kafka primeiro, com quem manda como chave; depois só a cópia de quem manda é gravada, e o site recebe a resposta. As cópias de quem recebe saem da própria fila, do mesmo jeito para uma pessoa, um grupo ou uma comunidade, assim o tempo da resposta nunca conta quem ignorou. Quem ignora não recebe nada, e quem mandou vê a mensagem enviada. Uma chave por envio, reservada por 25 horas, faz do clique duplo uma mensagem só; a mesma chave com outro texto é recusada. Cada cópia tem uma linha que decide a pasta, gravada com "só se ainda não existir", e as pastas a seguem; a listagem termina uma ida à lixeira que parou no meio. Não há contador de não lidas: é uma lista de ids, conferida com as cópias a cada contagem, então não precisa de job. Na lixeira, a cópia vence sozinha em 30 dias pelo próprio Cassandra. "Apagar" diz de qual pasta: um clique duplo nunca apaga para sempre. Apagar para sempre deixa uma marca por 14 dias, e o tópico `messages` guarda os eventos só por 7, para nenhum evento atrasado trazer a cópia de volta. Para comunidade, as Comunidades conferem a regra e devolvem os membros numa chamada só, com um retrato fixo do banco. Na cópia de uma mensagem para comunidade, os membros não são nomeados um a um. Abrir, marcar como lida e apagar avisam as outras abas da pessoa; o "responder" só olha a mensagem, sem marcá-la como lida. Mensagens não mandam e-mail. Quem sai do Orkult leva a caixa junto, inclusive as cópias que mandou.

**Sem fonte da época, deduzido:** as pastas "enviadas" e "lixeira" e os 30 dias da lixeira; o limite de 1.024 caracteres (igual aos recados) e de 100 no assunto; o máximo de 30 mensagens por hora; os 10 primeiros nomes em "para"; o "Re:" da resposta.

### 11. Bate-papo

**Entrega:** ver quem está on-line e conversar ao vivo, inclusive receber o que chegou enquanto estava fora.

- **Serviços:** Chat.
- **Fluxos:** `go-online`, `send-chat-message`, `catch-up-chat`, `chat-list-job`.

**Decidido ao construir:** a barra do bate-papo mora no layout das páginas de quem está logado, não na raiz, então as páginas estáticas continuam estáticas; as janelas sobrevivem à troca de página e ao F5 pelo sessionStorage, até 3 de uma vez. Cada aba tem uma conexão SSE só, dividida entre a página e o bate-papo. A página avisa a cada 60 s que segue aberta, com há quanto tempo a pessoa não mexe em nenhuma aba; o Redis guarda quem está on-line num conjunto que vence em 150 s, e uma varredura a cada 15 s avisa quem saiu sem dizer. Os avisos são só sinais ("presença mudou", "bate-papo com X mudou"); a barra junta os de 300 ms e pergunta de novo. Cada frase sobe por HTTP com um id do navegador, que tenta de novo em 1, 3 e 8 s; o id reservado na Cassandra faz da segunda tentativa a mesma frase. O número da frase vem de uma trava "só se ainda for N" na conversa, e as frases ficam em blocos de 10 mil, por 1 ano. O "lida até" só anda para a frente e nunca passa da última frase. A lista do bate-papo é montada no primeiro aviso do dia, com uma trava por pessoa, sem job que varra todo mundo: melhor amigo vale 100, cada recado que a pessoa escreveu para o amigo em 30 dias 5 (até 10), cada amigo em comum 1; as 50 maiores, mais quem a pessoa pôs e menos quem tirou. Um amigo novo entra na hora numa lista com lugar, e uma amizade desfeita sai das duas. Quem escolhe off-line não aparece para ninguém, mas segue vendo os amigos. Quem sai do Orkult leva as conversas junto. A denúncia fica para a etapa 13.

**Sem fonte da época, deduzido:** as notas da lista; os 150 s para cair; o limite de 20 frases por minuto e 2.000 letras; as 50 frases mostradas; o ano de guarda; as 3 janelas; a hora mostrada só depois de 5 minutos sem frases; as cores exatas da barra e das janelas, tiradas da captura oficial do Google Talk no Orkut.

### 12. Eventos

**Entrega:** criar um evento com mapa, convidar amigos, responder e enviar fotos.

- **Serviços:** Eventos.
- **Fluxos:** `create-event`, `invite-and-answer`, `self-invite`, `private-event`, `cancel-event`, `geocoding-off`.

**Decidido ao construir:** "meus eventos" e "eventos de X" são uma semana, de domingo a sábado, com as setas e o calendário da captura de out/2008, e não a lista de próximos e passados; em cima, o formulário de convidar a pessoa da página (ou de criar, na própria). O dono não é guardado entre os convidados: aparece primeiro, como "sim". Convidar e participar passam pelo Amigos (`CloseFriends`, o antigo `ChatPartners`), com as pessoas travadas na mesma transação. A data é conferida no fuso do evento, que vem do navegador e precisa existir no Postgres. O aviso ao dono a cada resposta e o de mudança ou cancelamento aos convidados ficam numa caixa "eventos" no início, servida pelo próprio Eventos e calculada do que cada um já viu: abrir a página do evento tira ele da caixa (o álbum e a edição não). As Notificações cuidam dos e-mails de convite, mudança e cancelamento, numa opção só ("eventos"), com o mesmo limite de um por hora de cada tipo, do aviso ao vivo e da atualização "vai a" para os amigos, que sai quando a pessoa deixa de ir, o evento é cancelado ou vira privado, e volta, uma vez, quando ele deixa de ser privado. A privacidade pode mudar depois; mudar só ela ou o título não manda e-mail. O álbum do evento é um só, criado na primeira foto, do dono do evento; cada foto é de quem enviou, que pode apagá-la, e o dono do evento apaga qualquer uma; não aparece entre os álbuns do dono nem é compartilhado por link. O Mídia pergunta ao Eventos se a pessoa pode enviar ao começar o envio; quem disser "não" naquele mesmo instante ainda pode ter a foto aceita, e ela ou o dono a apagam. Quem sai do Orkult tem os eventos que ainda vão acontecer cancelados, com aviso aos convidados, e depois todos os seus eventos e os álbuns deles apagados, os passados também; sai das listas de convidados e leva as fotos que mandou. O endereço vai ao Nominatim num worker, uma vez por segundo para o Orkult inteiro, com o resultado guardado 30 dias pelo endereço; cada evento é reservado por um worker de cada vez. Um 403 ou 429 para tudo por uma hora, sem contar como falha; uma falha do Nominatim faz o evento esperar 1 minuto, depois 2, 4…, e após 8 falhas ele fica só como texto. Um endereço mudado é procurado de novo, por velho que seja o evento. Os dados de exemplo já põem o ponto nesse cache, então nunca perguntam ao Nominatim; nos testes, um Nominatim falso. O mapa é desenhado no navegador com o Leaflet e os quadros do OpenStreetMap, com o crédito sempre à vista; o endereço dos quadros é configurável. Cancelar pede para marcar "sim, quero cancelar". O fuso de um evento novo vem do navegador depois que a página carrega. Criar duas vezes o mesmo evento (duas abas) faz dois: o botão só impede o clique duplo. O evento não tem imagem própria: a página de nov/2008 mostra só o ícone de pessoas.

**Sem fonte da época, deduzido:** os limites de 100 letras no título, 1.024 nos detalhes e 200 no endereço; 500 convidados, 100 de uma vez, 20 eventos por dia e até 2 anos à frente; o texto da privacidade "privado"; o lugar e o jeito do "Você vai?" e do "participar"; a caixa "eventos" do início e os textos dela; os textos dos e-mails; o mapa redondo em vez do alfinete do Google; o zoom do mapa.

**Terceiro marco: tudo que uma pessoa comum fazia já funciona, menos os apps.**

---

## Bloco 4 · Fechar o Orkut

### 13. Moderação e privacidade

**Entrega:** denunciar conteúdo, tratar as denúncias num painel da equipe, usar a página de configurações completa e excluir a conta em todos os serviços.

- **Serviços:** Moderação; Contas (suspensão e exclusão).
- **Site novo:** painel da equipe, em `apps/admin`.
- **Fluxos:** `report-and-remove`, `report-spam`, `report-chat`, `impersonation-report`, `unsafe-photo`, `suspend-account`, `delete-account`.

**Pesquisar antes:** não há captura da página de configurações.

**Decidido ao construir:**

- **Denúncias.** Denunciar exige estar conectado, ao contrário do d2; quem não está acha o canal da SaferNet no Centro de segurança. Cada serviço dono recebe a denúncia e manda à Moderação uma cópia do conteúdo (a do chat leva as últimas 20 falas, com o id `conversa/pessoa`). Vale uma denúncia por pessoa e caso, com limite diário no Redis, contado pelo código de cada denúncia (uma lida de novo não conta duas vezes). Uma denúncia que chega depois que o autor saiu do Orkult não abre caso, e a de quem já saiu fica sem o nome. Um tópico só é denunciado como spam, por qualquer membro menos o autor. Um recado marcado como spam vai para uma pasta "spam" por 30 dias. Uma comunidade sem dono tem o autor vazio, e não cabe suspender nem excluir conta.
- **Casos.** Motivos ilegais retêm o caso para a Justiça sozinhos. Uma denúncia nova reabre um caso arquivado, marcado ou de suspensão, mas não um de conteúdo ou conta removidos; reaberto, o caso passa a mostrar o conteúdo, o autor e o lugar como estão agora, e o motivo mais citado conta só as denúncias desde a reabertura. Casos decididos somem em 6 meses, se não estiverem retidos. Quem exclui a própria conta não leva junto os casos sobre si: eles ficam 6 meses a partir da saída, sem o id da pessoa, como depois de uma remoção pela equipe (os abertos continuam na fila); o registro da equipe fica 5 anos. O histórico do caso no painel esconde as simples visitas.
- **Equipe e painel.** O painel (`apps/admin`) é só em português e fica num endereço próprio, com login próprio (ver "login da equipe", na etapa 15). As ações de cada tipo ficam em `@orkult/contracts/moderation-actions`. A decisão trava o caso do começo ao registro, inclusive a chamada às Contas, e uma conta que já não existe não é suspensa nem removida (o caso continua aberto). Uma suspensão nova nunca encurta a que já existe.
- **Avisos.** Quem denunciou recebe um e-mail quando a equipe decide, com palavras que nunca dizem a medida. O autor não recebe aviso; quem teve a conta excluída vê "Seu perfil foi excluído" ao tentar entrar.
- **Filtro de segurança.** Ligado para todos, como no Brasil de dez/2008, e quem não está conectado conta como ligado. O dono sempre vê o que é seu. Depois de "continuar", só a própria foto mostra a imagem de verdade. O ícone do aviso foi feito no Flow (`docs/brand/unsafe-2k.jpg`). O índice da busca ganhou `unsafe` (no dev, `pnpm search:rebuild`). A capa de álbum, a foto do recado e a foto na página de denúncia também respeitam o filtro, e o `Thumb` exige a marca.
- **Configurações.** Quatro abas, geral, privacidade, notificações e bate-papo; "geral" abre primeiro (a ordem de 2008 não foi confirmada). Recados e depoimentos têm o seu alcance (amigos, amigos dos amigos, todos), todos abertos por padrão; o alcance (`Reach`) e a regra de quem ele alcança ficam num lugar só, em `friends.proto` e `@orkult/contracts/reach-rules`, para Recados e Mídia. Uma página de recados ou de depoimentos fechada não lista nada e diz isso, e o formulário de recado some para quem não pode escrever; o número de recados continua visível. Numa conversa, cada metade só aparece onde quem vê pode ler. Comentar fotos começa em "amigos" (só se comentava foto de amigo) e nunca vai além de quem vê a foto. Desligar as marcações mantém as que existem, e a própria pessoa ainda se marca. Ocultar as visitas vale nos dois sentidos: quem oculta ainda conta nas visualizações, mas nunca aparece, e não vê nomes na sua página; as visitas passadas saem das listas na hora. Os textos "não estão abertos para você" e "Você ocultou suas visitas" são nossos.
- **Excluir a conta.** Pede a senha e mostra uma página "conta excluída". Cada serviço apaga o que é seu ao ler o evento `deleted` e avisa as Contas.
- **Centro de segurança.** As partes da página de out/2008 (aviso do TAC, políticas, recursos, dicas, pais, autoridades, SaferNet), com texto nosso; também a página "Privacidade" do rodapé. O registro de acessos (pessoa, endereço e hora de cada login, inclusive o da confirmação do cadastro) fica 6 meses no Postgres das Contas, sem ligação com a conta, para durar depois dela; mandar para o S3 fica para quando houver nuvem. A Mídia tem o ponto de encaixe para comparar fotos com listas de imagens ilegais conhecidas, vazio, porque essas listas só vão para plataformas conveniadas: o que ele pegar é recusado e vira caso, sem denunciante.
- **Ferramentas.** turbo com concorrência 32, e `@orkult/admin#dev` depende só de `^build`. Nos testes do site, a cópia sem Contas mudou para a porta 4704, porque o painel usa a 4702, e o painel sobe junto. A suíte inteira cria contas demais de um endereço só e esbarra no limite de 100 e-mails de cadastro por hora; no dev, basta apagar `accounts:emails-from-one-place:*` no Redis.

**Sem fonte da época, deduzido:** o painel inteiro (2008 tinha uma ferramenta interna que nunca foi mostrada); os textos dos e-mails a quem denunciou; os dias de suspensão; a ordem da coluna do perfil ("denunciar abuso" depois de "criar depoimento"); os textos das configurações novas e da página de exclusão; o conteúdo da página "Privacidade".

### 14. Apps

**Entrega:** o diretório de apps, a instalação, a aprovação no painel e os 4 apps do Marble Jar: Pipoca, Mimos, Quem Me Conhece? e Xis ou Bola.

- **Serviços:** Apps; Busca (índice de apps); Moderação (denunciar e aprovar).
- **Fluxos:** `install-app`, `open-app`, `approve-app`, `app-activity`, `xis-ou-bola-move`.

**Decidido ao construir:**

- **Onde moram.** Os 4 apps são de um estúdio inventado, o Marble Jar, com um site à parte, `apps/marble-jar` (Astro, porta 4703 no dev), que serve os cartões XML, as páginas dos apps e a vitrine do estúdio, em português (`/`) e inglês (`/en/`), com uma página por app. O botão "Adicionar no orkult" abre a pesquisa do diretório pelo nome, porque o site não sabe o id do app no Orkult; o Orkult só guarda o cartão. O servidor do Xis ou Bola (porta 4705) guarda as partidas só com ids, e fala com o Orkult pela API REST com o token da visita. A semente cadastra os 4 apps como da Alice, aprovados pela Lu do painel, e alguns amigos já os têm e avaliaram; por isso `pnpm sample-people` precisa do `pnpm dev` rodando.
- **A janela.** Cada app roda num iframe do site dele, com `sandbox`, e só conversa por `postMessage`, conferido pela janela e pela origem. O site chama o Apps com o token que deu à janela, nunca com um que a mensagem traga. O token vale 1 hora; o de quem visita para de valer na hora em que o dono tira o app do perfil ou passa a ignorar a pessoa. A regra de janelas do Envoy (`frame-src`) aceita qualquer site HTTPS em todas as páginas: depois de um formulário, o Next passa à página seguinte sem carregá-la, e uma regra por página barraria o app. Só os componentes do próprio site desenham janelas.
- **O cartão.** Só HTTPS, menos o endereço do Marble Jar no dev, e um redirecionamento é conferido como o endereço digitado. Cada endereço de cartão é de um app só, para sempre. O cartão traz o id de quem o fez (`<Optional feature="orkult.developer"><Param name="id">…</Param></Optional>`, mostrado na página de desenvolvedores), e só essa pessoa o cadastra ou o lê de novo: ninguém prende o endereço do app de outro. O site do Marble Jar põe no cartão o id que vier em `?developer=`, porque no computador ele é de todo mundo; a semente e os testes dizem de quem é. Publicado, o site é de uma conta só: a geração grava nos cartões o id de `ORKULT_DEVELOPER_ID`, e avisa se ele faltar. Um cartão mudado espera a equipe, e o diretório segue com o aprovado.
- **Kit e manual.** Quem faz um app baixa do próprio Orkult o `orkult.js` (`/kit/orkult.js`, copiado de `packages/app-sdk` quando o site é gerado ou iniciado): um arquivo só, sem nada para instalar e sem depender do npm. O manual (`/apps/developers/guide`) é aberto a todos, em português e inglês; os limites dele vêm das próprias regras (`app-rules`), e um teste copia o app de exemplo da página e o roda dentro do Orkult.
- **Aprovação.** A equipe aprova ou recusa no painel (`/apps`), pela Moderação; recusar pede o motivo, que só o desenvolvedor vê. A decisão vale para o cartão que a equipe viu: se ele foi mandado de novo nesse meio-tempo, o painel avisa e mostra o novo. O Apps anuncia a decisão (`reviewed`) na mesma transação, e a Moderação escreve o registro a partir desse evento, uma vez só. O desenvolvedor usa o próprio app antes da aprovação, mas ele não posta atualização nem manda mensagem até ser aprovado, e o desenvolvedor não avalia o próprio app.
- **Atualizações e mensagens.** 3 atualizações por app e pessoa por dia (o Guia do Desenvolvedor de 2008), só do dono e só se ele deixou. Todos os avisos de um app usam o id dele como chave no Kafka, então nada que ele postou chega depois da saída dele. As mensagens de apps são mensagens comuns, de quem usa o app para amigos, 10 por dia somando todos os apps; uma segunda tentativa com a mesma chave não conta de novo, mas cada destinatário novo conta.
- **Retirar e excluir.** Um app denunciado e removido, ou cujo desenvolvedor saiu do Orkult, sai do ar: some do diretório, da busca e das atualizações, e os dados de todos nele são apagados, cada pessoa travada para nenhuma gravação ficar para trás. Do app de quem saiu fica só o endereço e o título, sem dono.
- **Busca.** A pesquisa de apps fica só no diretório (`/apps?q=`), num índice próprio, com versões como os outros; os cartões vêm do Apps, na ordem da busca.

**Sem fonte da época, deduzido:** o visual do diretório e da caixa de pesquisa; o painel de aprovação; a página do desenvolvedor; o limite de 25 apps por desenvolvedor; o tamanho das chaves dos dados.

### 15. Acabamento

**Entrega:** uma revisão do site inteiro e o projeto publicado no GitHub.

- Comparar todas as telas com as referências, de novo e em conjunto.
- Testar o caminho completo com muita gente de exemplo.
- README final, com imagens e como rodar.

**Decidido ao construir (revisão visual, 21/12/2026):**

- **Menu da esquerda, cabeçalho, rodapé e caixas do perfil** refeitos sobre as capturas do fim de 2008: três grupos com linhas, a bolinha e "disponível ▼" junto do nome, a aba da página em negrito, "ver o aplicativo inteiro »", e "ignorar" e a paquera dentro de "mais »". Os feeds saíram do menu e viraram uma linha do perfil.
- **"atualizações" de um amigo:** uma página só com as dele, com as mesmas regras da caixa da página inicial.
- **Comunidade sem entrar:** quem não entrou lê a descrição, a categoria e o número de membros. O dono e os moderadores não aparecem, por serem dados de pessoas, e o fórum, as enquetes, os eventos e os membros pedem para entrar.
- **Álbum:** 12 fotos por página ("exibindo 1-12 de 46"), "compartilhado com…", "editar todas as fotos" (legendas e capa) e "reordenar fotos" (arrastar, ou as setinhas, que servem ao teclado; cada troca é salva na hora).
- **Envio de fotos:** a caixa do enviador de 2008, sem Flash: até 100 por vez, com miniatura e "remover", 4 indo juntas. A que falha fica na caixa com o motivo.
- **Ficou de fora, por decisão:** "Sorte de hoje", número de amigos ao lado dos nomes, mapa parado e estrelas nos eventos.
- **Corrigido no caminho:** o Xis ou Bola recusava todos os jogadores desde que o cartão passou a dizer quem o fez (etapa 14), porque comparava o endereço do cartão com o `?developer=` junto.

**Decidido ao construir (site cheio de gente, 21/12/2026):**

- **`pnpm sample-crowd`** cria 300 pessoas em volta de uma só, a Nina: 260 amigos, fãs e recados, 40 pedidos, 100 depoimentos, 46 fotos, uma foto com 100 comentários, 90 mensagens, um evento com 261 convidados e uma comunidade com 301 membros.
- **Depoimentos** em páginas de 20, os recebidos e os escritos; os que esperam resposta mostram os 20 mais novos.
- **Comentários de uma foto** em páginas de 20, com "comentários mais antigos". Antes só os 200 mais novos podiam ser lidos.
- **Convidados de um evento:** a coluna mostra 10 de cada resposta, e "ver todos" abre a lista em páginas. Ao editar, aparecem 10 nomes "e mais 250".

**Decidido ao construir (revisão de segurança, 21/12/2026):**

A revisão atacou o site pela porta de fora e leu todos os serviços procurando falhas de permissão, pedidos ao mesmo tempo e restos de quem saiu. Não achou como entrar na conta de outro nem como ler o que não se pode ver. O que foi corrigido:

- **Limites novos** (números nossos, não de 2008): 100 pedidos de amizade por dia, 500 álbuns por pessoa, 10 comentários de foto por minuto e 30 mudanças de evento por dia que avisam os convidados. "ana+1@" e "ana+2@" contam como a mesma caixa nos convites, no cadastro e no descadastro.
- **Textos.** O caractere nulo sai de todo texto na entrada, porque o Postgres o recusa e a denúncia que o trazia nunca era gravada. O título de um feed é cortado antes de ser lido, porque um título feito de propósito prendia o Perfil.
- **Ao mesmo tempo.** Trocar a capa, mover e apagar fotos travam primeiro o álbum, para uma operação nunca esperar pela outra em círculo.
- **E-mails.** Os da conta (senha, confirmação) têm a sua própria leitura do Kafka; antes esperavam atrás de um aviso que não conseguia sair.
- **Quem saiu do Orkult.** Uma página deixada aberta não traz de volta opções, grupos, convites nem álbuns de evento; uma mensagem de bate-papo ou um spam gravados no mesmo instante também somem. O fórum esquece o último autor, e os casos da Moderação perdem o id de quem saiu, seja autor, denunciante ou dono da página.
- **Apps.** Um app só lê os amigos de quem está usando se essa pessoa o adicionou.
- **Ficou assim, de propósito:** pedir amizade a um id que não existe não dá erro (o limite diário cobre); a Busca não tem limite por pessoa; o título e o texto denunciados ficam no caso, porque são a prova; sem o Redis, os limites por minuto deixam passar em vez de parar o site.

**Decidido ao construir (login da equipe, 21/12/2026):**

Antes, a equipe entrava no painel com a conta do Orkult, marcada por um comando. Agora o painel tem endereço, contas e login só dele, como numa ferramenta interna de verdade.

- **Endereço.** `admin.` na frente do endereço do site (no dev, <http://admin.localhost:4700>). O Envoy continua a única entrada e escolhe pelo endereço. Para o navegador são dois sites: o cookie de um nunca vai para o outro, e a empresa pode fechar só o `admin.` numa rede interna. `/painel` não existe mais.
- **Serviço Equipe** (`services/staff`, porta 4728, banco próprio). Guarda quem é da equipe, o papel, a senha e as sessões. Uma conta do Orkult não entra no painel, nem o contrário. O id é um uuid, para nunca se confundir com o de uma pessoa do Orkult.
- **Papéis.** Dono (um só), administrador e moderador. Cada um convida e remove só quem está abaixo. O moderador cuida dos casos e dos apps; o registro e a equipe são do administrador para cima. A Moderação pergunta o papel à Equipe em toda chamada.
- **Entrar.** E-mail, senha e o código de 6 números do telefone (TOTP, RFC 6238), juntos na mesma tela, com um erro só para os três. Vale o código atual e o anterior, e cada um uma vez só. 10 códigos errados com a senha certa param a conta por 1 hora, e a pessoa recebe um e-mail, porque alguém sabe a senha dele. Sem o Redis, ninguém entra (o contrário do site).
- **Senha.** De 12 a 128 caracteres, sem exigir símbolos nem troca de tempos em tempos; as fáceis de adivinhar são recusadas (NIST SP 800-63B-4).
- **Sessão.** Acaba depois de 1 hora parada ou de 12 horas no total (o NIST aceita até 24), e não há "continuar conectado".
- **Link de acesso.** O convite, o novo acesso de quem perdeu a senha ou o telefone e o primeiro acesso do dono são a mesma coisa: um link de uma vez só, em que a pessoa escolhe a senha e liga o telefone. Vale 24 horas por e-mail e 1 hora pelo comando. Não existe "esqueci a senha" na tela: quem está acima manda o novo acesso, que derruba o antigo na hora.
- **O dono** nasce por comando no servidor (`create-owner`), uma vez só, e volta por outro (`recover-owner`). Nenhuma tela cria nem remove o dono.
- **Segredos.** Do link e da sessão o banco guarda só o hash; a chave do código do telefone fica cifrada (AES-256-GCM), com a chave mestra fora do banco (`STAFF_SECRETS_KEY`).
- **Registro.** A Equipe tem o seu, só de inserção e guardado por 5 anos como o da Moderação: entradas, saídas, códigos errados, convites, novos acessos e remoções, com o endereço de rede. O painel mostra os dois em abas.
- **O que se perdeu, de propósito.** O programa não sabe mais que conta do Orkult é de quem da equipe, então não impede ninguém de julgar o próprio caso ou aprovar o próprio app: virou regra de trabalho, escrita no painel, e tudo fica no registro.
- **Fica para depois:** chave de acesso (passkey), que resiste a site falso; o NIST pede que ela seja oferecida ao lado do código.

**README final (21/12/2026):** imagens do site rodando com as pessoas de exemplo, em `docs/images/`; elas não mostram vídeos do YouTube, que são de outras pessoas.

**O que tinha faltado (22/12/2026):** duas coisas da época que ninguém tinha decidido fazer nem deixar de fora.

- **Lista de presentes:** um campo da aba geral, com chave própria (começa em "amigos"), logo depois de "quem sou eu". No próprio perfil tem "editar" à direita, como na Ajuda de nov/2007.
- **Pergunte aos amigos** (Ask Friends, nov/2007), no Recados. Fluxo: `ask-friends`. Entre os amigos, até 10 são avisados: os que já responderam com o mesmo marcador, mais ainda se receberam "obrigado!", e os que escrevem sobre o assunto nos gostos do perfil (só nos campos sem chave). Um pouco de sorte faz todos serem lembrados às vezes. A pergunta a amigos escolhidos não existe para os outros. Uma resposta por amigo, sem editar; a de quem é ignorado fica escondida, e ele não descobre.
- **Fora da época, de propósito:** em 2007 o "ask friends" só funcionava em inglês, e ele não aparece nas capturas em português de dez/2008. Aqui vale nas duas línguas.
- **Sem fonte da época, deduzido:** todos os textos em português, o desenho da página, os 16 marcadores sugeridos, os 10 avisados e o peso de cada sinal, os limites (1.024 letras, 20 perguntas por dia, 50 respostas por pergunta), "não responder" e os avisos na página inicial. Não sai e-mail, porque nenhuma fonte fala de um. O link do menu já vem ligado, sem passar por "add stuff".

**A lista fechada (22/12/2026):** uma auditoria leu o blog oficial de 2007 e 2008 e 246 artigos da Ajuda da época, e comparou tudo com o nosso código. Faltavam 36 recursos, e todos foram construídos. A lista, com a fonte de cada um, está em [`docs/research/details/12-audit-2008.md`](research/details/12-audit-2008.md). Fluxos novos: `ban-member`, `change-contact-email` e `scrap-alert`.

**Decidido ao construir:**

- **Mensagem anônima:** quem escreveu fica guardado só dentro das Comunidades, para a própria pessoa poder apagar, para a exclusão da conta e para a equipe. "Excluir todas as mensagens deste usuário" deixa as anônimas dela, porque apagá-las mostraria de quem eram.
- **Cargos:** ninguém remove, bane ou muda o cargo de quem é igual ou está acima. O co-dono faz tudo o que o dono faz, menos apagar ou transferir a comunidade e escolher co-donos.
- **E-mail de contato:** só muda depois do clique no link, com a pessoa conectada. O e-mail de entrar continua o mesmo, e o endereço antigo recebe um aviso.
- **Mapa dos amigos:** mostra a cidade do perfil, nunca um endereço, e só de quem deixa você ver o local. A busca do ponto divide com os eventos o limite de 1 pedido por segundo ao Nominatim.
- **Perfil completo só para alguns:** quem fica de fora também não vê amigos, fãs, comunidades, feeds nem aplicativos, mesmo digitando o endereço. Recados, depoimentos, fotos e vídeos seguem a privacidade própria de cada um.
- **Aviso de fã, de marcação em foto e de convite para comunidade:** chega uma vez só, para sempre. Quem você ignora não avisa nada.
- **Links para fora:** pedem confirmação nos recados, no bate-papo e nos feeds. As mensagens privadas não têm links clicáveis.
- **Sem fonte da época, deduzido:** a pesquisa dentro da comunidade, os co-donos (até 2) e a escolha dos países de quem pede amizade, de que só sobrou o título; e os textos em português que não apareciam em nenhuma captura.
- **Ficou de fora:** pôr num recado a foto de um endereço da internet, porque o Orkult não mostra imagens de outros sites.

**Último marco: Orkult pronto.** Só depois dele se fala numa versão moderna.

---

## Fora do plano

- **Captcha:** adiado por decisão, sem etapa.
- **Versão celular (m.orkut):** fora do escopo por decisão (21/12/2026); fica só a web. A pesquisa de como ela era em 2008 está em `docs/research/details/11-mobile.md`.
- **Versão moderna:** será outro projeto.
- **Publicar de verdade:** por enquanto o projeto só roda no computador de quem o clona. Quando houver hospedagem, o Terraform monta o ambiente dela (decidido em 23/12/2026). O código já está pronto para isso: cada serviço recebe os endereços pela configuração, e a conversa entre as peças já é criptografada, também no computador (24/12/2026), com a lista de quem chama quem em `packages/contracts/src/callers.ts`. Na hospedagem, quem faz e renova os certificados é ela, no lugar de `tools/certificates`.
