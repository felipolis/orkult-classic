<h1 align="center">Orkult Clássico</h1>

<p align="center">
Uma homenagem ao <b>Orkut de dezembro de 2008</b>.<br>
Por fora, o visual da época. Por dentro, 15 microsserviços escritos do zero.
</p>

<img src="docs/images/home.webp" alt="A página inicial da Alice: amigos, comunidades, um pedido de amizade, eventos e uma conversa aberta no bate-papo">

O Orkult Clássico é um projeto de estudo: refazer o Orkut como ele era no fim de 2008, com recados, depoimentos, comunidades, bate-papo e joguinhos, e construir por trás dele um sistema como o de uma rede social de verdade. Cada tela foi refeita a partir de [pesquisa sobre a época](docs/research/orkut.md), e o que não achamos em fonte nenhuma está marcado como dedução.

Sem ligação com o Google nem com o Orkut original. Nenhuma conta, foto ou recado daquela época está aqui, e as pessoas das imagens não existem: foram geradas por IA.

## Como é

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
<td width="50%"><img src="docs/images/game.webp" alt="Uma partida de Xis ou Bola entre a Alice e o Ben"><br><sub>Xis ou Bola, um dos 4 apps do Marble Jar</sub></td>
<td width="50%"><img src="docs/images/topic.webp" alt="Um tópico sobre como cada um toma o café, com quatro respostas"><br><sub>Um tópico do fórum</sub></td>
</tr>
</table>

## Como rodar

Precisa de [Node 26](https://nodejs.org), [pnpm](https://pnpm.io) e [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto. No Linux também precisa ser o Docker Desktop: no Docker comum, o Envoy não alcança o site.

```sh
pnpm install
pnpm dev
```

Abra **<http://localhost:4700>**. Nenhum e-mail sai do seu computador: todos caem numa caixa de correio de mentira, em **<http://localhost:4725>**. É lá que está o link para confirmar a conta.

Para ter gente com quem conversar, rode `pnpm sample-people` com o `pnpm dev` no ar: ele cria 12 pessoas de mentira, com fotos, amizades, recados, depoimentos, perguntas aos amigos, abas preenchidas, feeds, álbuns, vídeos favoritos, seis comunidades, mensagens, conversas, eventos, os 4 apps do Marble Jar (enviados pela Alice, já aprovados), algumas denúncias e atualizações das últimas 24 horas, pelos mesmos caminhos do site. Entre como `alice@example.com` (ou `ben@`, `chloe@`…), com a senha `orkult-sample`. Rodar de novo não muda nada.

O painel da equipe fica em <http://admin.localhost:4700> e tem contas só dele. As pessoas de exemplo trazem uma: a Lu, administradora (`lu@example.com`, senha `quintal com jabuticabeira`), e `pnpm staff-code lu@example.com` diz o código que o telefone dela mostraria agora. Para ter a sua conta, a de dono, rode `pnpm --filter @orkult/staff create-owner <e-mail>` e abra o link que ele mostra. Chrome, Edge e Firefox abrem esse endereço sozinhos; se o seu navegador não abrir, ponha `127.0.0.1 admin.localhost` no arquivo `hosts`.

Para ver o site cheio, rode `pnpm sample-crowd`: ele cria mais 300 pessoas em volta da Nina (`nina@example.com`, mesma senha), com centenas de amigos, recados e membros de comunidade. As 13 de cima ficam como estão.

O Docker usa cerca de 5 GB de memória (o Cassandra e o OpenSearch ficam com cerca de 1,5 GB cada). Em <http://localhost:4700/api/health>, `{"status":"ok"}` quer dizer que o caminho até o banco responde.

O Envoy aceita 120 formulários por minuto de cada endereço. No seu computador ele só conta e não bloqueia, porque todos os testes saem do mesmo endereço: quem desliga o bloqueio é `infra/envoy/local-runtime/`. Fora dele, o limite vale.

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

## O que dá para fazer

Clique em cada parte para ver os detalhes. O site existe em português e em inglês; o painel da equipe, só em português.

<details>
<summary><b>Conta e login</b></summary>

- **Criar a conta** com e-mail e senha, e confirmar pelo link que chega por e-mail. A conta só nasce depois disso. O link pede a senha, então um estranho que use o seu endereço não ganha nada.
- **Entrar e sair**, com "Salvar as minhas informações" e limite de tentativas.
- **Recuperar a senha** por um link que vale uma vez só e fecha as sessões abertas.
- Tudo em português e em inglês, dos e-mails às telas. O site começa no idioma do navegador, a troca fica no rodapé, e a escolha fica guardada na conta.

</details>

<details>
<summary><b>Perfil: abas, status, fãs, depoimentos e paquera</b></summary>

- **As cinco abas do perfil** (geral, social, contato, profissional e pessoal), cada campo com a sua chave de "quem vê". "ver perfil inteiro" mostra tudo o que você pode ver de alguém.
- **O seu perfil do seu jeito**: corte a foto antes de enviar, arraste as caixas para a ordem que quiser, escolha quais aparecem e quem vê o perfil inteiro. Os interesses são links para achar quem gosta do mesmo.
- **Status** embaixo do nome, com negrito e carinhas.
- **Fãs e carma**: na sua lista de amigos, clique na estrelinha para virar fã e nos ícones para dar confiável, legal e sexy. Ninguém sabe quem deu o quê, e o carma só aparece depois de 3 votos. Os fãs têm uma página, e um fã novo chega como mensagem.
- **Visitantes**: na página inicial, quantas vezes seu perfil foi visto e quem passou por lá por último.
- **Depoimentos**: só amigos escrevem, e o depoimento só aparece no perfil depois que o dono aceita. Quem escreveu não fica sabendo se foi recusado.
- **Lista de presentes**: um campo da aba geral para os amigos saberem o que dar. Começa visível só para eles.
- **Pergunte aos amigos**, no menu da esquerda: faça uma pergunta e ponha um marcador, como "comida" ou "filmes". Ela pode ir entre todos os amigos, e o Orkult avisa até 10 que devem saber, ou só para os que você escolher, e aí ninguém mais fica sabendo dela. As respostas aparecem juntas, e você agradece com um clique.
- **Paquera**: no "mais »" do perfil de quem preencheu a aba pessoal, ponha a pessoa nas suas "paqueras" ou em "gatos e gatas". As listas são secretas. Se duas pessoas se põem nas paqueras uma da outra, as duas recebem um e-mail.
- **Cantadas**: mande uma frase pronta ou a sua para quem preencheu a aba pessoal. Ela chega por e-mail, com o seu nome, e só vai uma por dia para a mesma pessoa.
- **Feeds**: até 5 sites (RSS ou Atom) no seu perfil, lidos mais ou menos uma vez por dia. Você escolhe quem os vê.

</details>

<details>
<summary><b>Amigos e grupos</b></summary>

- **Criar o perfil** logo depois de confirmar o e-mail, com foto e dados básicos. Cada dado tem a sua chave de "quem vê" (só eu, amigos, amigos dos amigos, todos), e "Quem vê meu perfil assim?" mostra o perfil pelos olhos de cada um.
- **Visitar perfis** e ver os amigos de cada um, com os amigos em comum marcados. Cada pessoa tem um número de 19 dígitos sorteado, como os uids do Orkut, para que ninguém percorra os perfis contando 1, 2, 3…
- **Pedir amizade** com uma mensagem curta. O pedido aparece no início de quem recebe e chega por e-mail. Quem aceita já escolhe os grupos.
- **Grupos de amigos**: os cinco de 2008 (melhores amigos, família, amigos, escola, trabalho) e outros que você criar, até 30. Só você vê os seus grupos.
- **Ignorar** alguém: o pedido dessa pessoa nunca chega até você, e ela não fica sabendo.
- **Desfazer amizade** e **convidar amigos** por e-mail, várias pessoas de uma vez, com a sua mensagem.
- **Mapa dos amigos**: a cidade de cada amigo que deixa você ver o local.
- **Favoritos**: uma lista de perfis que só você vê.
- **Quem pode pedir amizade**: escolha os países. Quem é de outro lugar precisa saber o seu e-mail.

</details>

<details>
<summary><b>Recados</b></summary>

- **Deixar recados** na página de qualquer pessoa, com cores, negrito, itálico, sublinhado e carinhas (veja "dicas de recados"). HTML, links e vídeos do YouTube só entre amigos, e o que não for seguro some. Dá para visualizar antes de enviar.
- **Responder** um recado: a resposta vai para a página de quem escreveu, e "Exibir essa conversa" mostra as duas páginas juntas.
- **Apagar** um recado ou vários de uma vez: o dono da página apaga qualquer um; quem escreveu, só os seus.
- **O contador muda sozinho**: com a sua página de recados aberta, um recado novo aparece sem recarregar. Nas outras páginas, uma janelinha no canto mostra o começo dele. Quem recebe também ganha um e-mail.
- Mandar muitos recados seguidos para a mesma pessoa pede uma pausa de alguns minutos, e o recado de quem você ignora fica escondido de você, sem que a pessoa saiba.

</details>

<details>
<summary><b>Fotos e vídeos</b></summary>

- **Álbuns de fotos**, cada um para todos, só para os amigos ou só para amigos escolhidos (um a um ou por grupo). Escolha até 100 fotos de uma vez, em JPG, PNG ou GIF de até 10 MB, veja as miniaturas, tire as que não quer e envie tudo junto. A foto vai direto do navegador para o armazenamento, e o Orkult tira dela os dados escondidos (local, câmera) antes de mostrar.
- **Legendas, capa e ordem** das fotos: em "editar todas as fotos" você escreve as legendas de uma vez, e em "reordenar fotos" arrasta cada uma para o lugar.
- **Comentários** do dono e dos amigos nas fotos.
- **Marcar amigos** numa foto, arrastando um quadro sobre o rosto. Quem foi marcado recebe um e-mail e acha a foto em "fotos comigo".
- **Compartilhar um álbum por e-mail**, mesmo com quem não tem conta: cada pessoa recebe um link só dela, que para de funcionar quando você a remove.
- **Vídeos favoritos**: cole o endereço de um vídeo do YouTube. O título vem do próprio YouTube, e você escolhe quem vê os seus vídeos.
- **No perfil**, os contadores de fotos e vídeos, as 8 fotos e os 4 vídeos mais recentes que você pode ver.
- **Foto no recado**: "adicionar foto" usa uma foto dos seus álbuns ou uma nova, e põe a nova no álbum "Fotos dos recados", que todos veem, como os recados. Ela só aparece quando o recado sai; se você desistir, ela some sozinha em um dia.

</details>

<details>
<summary><b>Atualizações, aniversários e configurações</b></summary>

- **Atualizações dos amigos** na página inicial: fotos novas, vídeos favoritos, mudanças no perfil, status e depoimentos aceitos das últimas 24 horas. Chegam sem recarregar a página, e dá para ver só as de um grupo, como "melhores amigos". Em "atualizações", as dos últimos 30 dias.
- **Minhas atualizações**: o que os seus amigos veem de você. Oculte uma delas, ou todas, em "configurações".
- **Próximos aniversários** dos amigos, na página inicial.
- **Comentários nas suas fotos**: os 5 últimos, na página inicial.
- **Cada aviso do seu jeito**: por e-mail, por mensagem ou os dois.
- **Configurações**, em quatro abas. Em "geral", o idioma, o filtro de segurança e "excluir minha conta". Em "privacidade", quem escreve e quem lê os seus recados, quem lê os depoimentos, quem comenta as fotos, quem vê os vídeos e os feeds, se você aceita ser marcado em fotos, se aparece nas visitas de perfil e quais atualizações saem. Em "notificações", que e-mails receber: sai no máximo um de cada tipo por hora, e o link no fim de cada e-mail desliga aquele tipo, mesmo sem entrar no site. Em "bate-papo", quem fica na sua lista.

</details>

<details>
<summary><b>Comunidades</b></summary>

- **Comunidades**: criar uma com nome, categoria, idioma, país, descrição e foto, e participar. Há quatro jeitos de entrar: pública (entra na hora), moderada (o dono ou um moderador aprova o pedido), validada (só quem abre o link enviado a um e-mail do domínio) e com o conteúdo só para membros. Quem não entrou no site lê a descrição, sem o nome de ninguém.
- **Fórum**, com tópicos e respostas em páginas, a mesma formatação dos recados, mensagens anônimas quando o dono deixa, e uma pesquisa só daquela comunidade. Quem escreveu, o dono e os moderadores podem apagar.
- **Enquetes**, com imagens, uma ou várias respostas, comentários e data para acabar, e **eventos da comunidade**, os próximos primeiro.
- **Dono e moderadores**: o dono escolhe até 2 co-donos e 10 moderadores, edita a comunidade, desliga ou esconde o fórum, as enquetes e os eventos, e pode transferir a comunidade; quem recebe vê o aviso amarelo na página inicial. Uma comunidade sem dono passa para o primeiro membro que pedir.
- **Cuidar da comunidade**: aceitar ou recusar todos os pedidos, remover ou banir alguém, excluir tudo o que a pessoa escreveu e tirar spam, um por um ou vários de uma vez.
- **Convidar amigos** e **comunidades relacionadas**, até 9: as que o dono escolhe e as que têm mais membros em comum.
- **Minhas comunidades** na página inicial e no perfil, as comunidades em comum e o link "ver notícias", que abre o Google Notícias.

</details>

<details>
<summary><b>Busca</b></summary>

- **Pesquisa do orkult**, na caixa do topo: pessoas, comunidades e tópicos dos fóruns, sem se importar com acentos, de 12 em 12 até o milésimo resultado. Seus amigos vêm primeiro, depois os amigos deles, e quem mora perto ganha um empurrão. Abas por tipo, filtros de local e idioma à direita, e "refinar os resultados" para sexo, idade, relacionamento, filhos, orientação sexual e categoria. Só conta o que cada pessoa mostra para todos no perfil, e tópicos de comunidades fechadas nunca aparecem. Quando quase nada combina, vem o "Você quis dizer".

</details>

<details>
<summary><b>Mensagens e bate-papo</b></summary>

- **Mensagens** privadas, com assunto, para qualquer pessoa, amiga ou não, pelo "enviar mensagem" do perfil, ou para um grupo de amigos. Ficam em "caixa de entrada", "enviadas" e "lixeira", e apagar a sua cópia nunca apaga a de quem recebeu. Na lixeira, somem sozinhas em 30 dias. As não lidas aparecem em "mensagens (N)" e no envelope da página inicial, e mudam sem recarregar a página. Quem você ignora não te escreve, e nem fica sabendo.
- **Mensagem aos membros** de uma comunidade, como em 2008: só o dono e os moderadores, só numa comunidade moderada com menos de 1.000 membros, e só se o dono ligar a opção.
- **Bate-papo** ao vivo, na barra do pé de toda página: "bate-papo (N)" abre os amigos on-line, com a bolinha verde (disponível), laranja (ausente, depois de 10 minutos parado) ou vermelha (ocupado). As janelas ficam no canto e seguem abertas de uma página para outra, com as carinhas e os links. Embaixo do nome você escolhe disponível, ocupado ou off-line. Só amigos conversam, e quem chega depois recebe o que foi escrito enquanto estava fora. Quem vê você on-line é a sua lista do bate-papo, montada uma vez por dia com os amigos mais próximos, e você muda quem fica nela nas configurações.

</details>

<details>
<summary><b>Eventos</b></summary>

- **Eventos**: em "eventos", no menu do perfil, a semana de domingo a sábado, com as setas para ir e voltar, como em 2008, e em cima o formulário para criar um evento ou convidar aquele amigo. Cada evento tem data, hora, local, detalhes com a formatação dos recados e uma de três privacidades: aberto (todos veem e podem entrar), público (todos veem, só os convidados participam) e privado (quem não foi convidado nem sabe que existe). Só amigos podem ser convidados, até 500. Cada um responde sim, talvez ou não, e os amigos de quem vai veem "vai a" nas atualizações, menos em eventos privados.
- **Mapa do local**: o endereço vira um ponto no mapa do [OpenStreetMap](https://www.openstreetmap.org/copyright), procurado no Nominatim no máximo uma vez por segundo e guardado por 30 dias. Com `GEOCODING=off` nos serviços Eventos e Perfil, o endereço aparece só como texto.
- **Fotos do evento**: o dono e quem vai enviam fotos para um álbum do evento; o dono do evento pode apagar qualquer uma.
- **Avisos**: um convite, uma mudança ou um cancelamento chega por e-mail e na caixa "eventos" da página inicial, que também mostra ao dono as respostas novas. Só o dono edita e cancela; cancelado, o evento continua no ar, marcado. Depois do dia, as respostas fecham, mas as fotos continuam.

</details>

<details>
<summary><b>Denúncias, privacidade e o painel da equipe</b></summary>

- **Denunciar abuso** em perfis, comunidades, tópicos, fotos e conversas do bate-papo, escolhendo o motivo; uma cópia do conteúdo vai junto. É preciso estar conectado; quem não está acha no "Centro de segurança" o canal de denúncias da SaferNet. Recados, mensagens e pedidos de amizade de propaganda são marcados como spam ali mesmo e ficam numa pasta "spam" por 30 dias. Quem foi denunciado nunca sabe por quem.
- **Painel da equipe**, em <http://admin.localhost:4700>, separado do Orkult: contas próprias, com e-mail, senha e o código do telefone. São três papéis: o dono convida administradores e moderadores; administradores convidam moderadores; moderadores cuidam dos casos. O convite vai por e-mail e vale 24 horas, e quem é removido sai na mesma hora. Dentro, a fila de casos, com o conteúdo ilegal sempre primeiro; pegar um caso, ver a cópia e as denúncias, e decidir: remover, marcar como impróprio ou seguro, suspender a conta por alguns dias, excluir a conta ou arquivar. Cada passo fica num registro guardado por 5 anos, e o conteúdo ilegal fica retido para a Justiça. Quem denunciou recebe um e-mail quando a equipe decide; quem foi denunciado só descobre se a conta for excluída, ao tentar entrar. Outro registro, só para quem administra, diz quem entrou no painel, quem convidou e quem removeu.
- **Links para fora do Orkult** perguntam antes de abrir e mostram o endereço de verdade.
- **Filtro de segurança**, ligado para todos: fotos, perfis e comunidades marcados como impróprios aparecem atrás de um aviso, com "continuar" para ver. Desliga em "configurações". O dono sempre vê o que é seu.
- **Excluir a conta**, com a senha: perfil, amigos, recados, depoimentos, fotos, vídeos, comunidades e eventos somem de todos os serviços. Só os registros de acesso (quem entrou, de onde e quando) ficam, até completarem 6 meses.
- **Centro de segurança** e **Privacidade**, no rodapé: dicas, conselhos para os pais, como denunciar e o que o Orkult guarda.

</details>

<details>
<summary><b>Aplicativos</b></summary>

- **Aplicativos**, no menu da esquerda: o diretório com os mais populares, os mais novos e os que os amigos adicionaram, a pesquisa de aplicativos, a página de cada um com as avaliações, e até 25 no seu perfil, que você põe em ordem e escolhe se aparecem para os outros. Cada app roda numa janela do site dele, separada do Orkult, e pode postar até 3 atualizações por dia para os amigos e mandar mensagens, se você deixar.
- **Os 4 apps do Marble Jar**, um estúdio inventado: Pipoca (a sua lista de filmes), Mimos (presentes para os amigos), Quem Me Conhece? (um teste sobre você) e Xis ou Bola (o jogo da velha contra um amigo). Moram no site do estúdio, em `apps/marble-jar`, que também é a vitrine deles: em <http://127.0.0.1:4703>, em português e inglês, com uma página para cada app.
- **Modo desenvolvedor**: em <http://localhost:4700/apps/developers>, qualquer pessoa manda o endereço do cartão XML de um app, que traz o código dela para provar que é dona, testa sozinha e espera a equipe aprovar no painel ("aplicativos"). Quem usa pode denunciar um app, e a equipe o tira do ar.
- **Manual do desenvolvedor**, em <http://localhost:4700/apps/developers/guide>: um primeiro app para copiar, tudo o que um app pode pedir, os limites e a API para quem tem servidor. O kit, `orkult.js`, é um arquivo só, que se baixa ali mesmo.

<img src="docs/images/marble-jar.webp" alt="O site do Marble Jar: um pote de bolinhas de gude e os quatro apps, cada um numa bolinha">

</details>

**De fora, por decisão:** a versão para celular, o captcha e a importação de contatos. No rodapé, "Blog" e "Ajuda" estão ali como em 2008, mas abrem "Página não encontrada".

## Como funciona por dentro

O navegador só fala com o **Envoy**, a porta de entrada. Atrás dele, o site monta as páginas e pergunta a cada serviço por gRPC. Cada serviço cuida de uma parte e **tem o próprio banco**: nenhum lê o banco do outro.

Quando algo acontece, o serviço avisa os outros pelo **Kafka**, sem esperar por eles. Um recado novo, por exemplo, vira um e-mail, uma mudança no contador da página aberta e um ponto na lista do bate-papo.

**Nenhum aviso se perde**, mesmo com uma parte fora do ar:

- **Nos serviços de Postgres**, o aviso é gravado na mesma transação do dado, e o Debezium o leva ao Kafka.
- **Nos Recados e nas Mensagens**, que guardam no Cassandra, é o contrário: primeiro o aviso chega ao Kafka, depois o texto é gravado. Se a gravação cair no meio, o próprio serviço a termina lendo o aviso.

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

Para ver tudo isso acontecendo, abra o passeio animado: são 74 histórias, como "deixar um recado" ou "o Kafka caiu", contadas passo a passo.

<img src="docs/images/viewer.webp" alt="O passeio animado: o mapa dos serviços acende no caminho de um recado, e um cartão explica cada passo">

```sh
pnpm --filter @orkult/system-viewer dev
```

Ele fica em <http://localhost:4810>. As decisões, com o motivo de cada uma, estão no [plano de construção](docs/plan/roadmap.md) e nos diagramas de [`docs/architecture`](docs/architecture).

## Onde está cada coisa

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
packages/service-kit/   o que todo serviço repete: início, banco, eventos e saúde
packages/test-kit/      Postgres, Cassandra, Kafka e OpenSearch descartáveis para os testes
packages/ui/            as peças do castro, o layout de 2007 a 2009, refeitas em CSS
packages/tsconfig/      regras de TypeScript
infra/                  Docker: Envoy, Postgres, Cassandra, Redis, Kafka, Debezium, OpenSearch, SeaweedFS e Mailpit
docs/                   plano, arquitetura, pesquisa e marca
tools/                  visualizadores da arquitetura e as pessoas de exemplo
```

### Dentro do site

O `apps/web/src` segue uma das organizações do [guia do Next.js](https://nextjs.org/docs/app/getting-started/project-structure#store-project-files-outside-of-app): a pasta `app` só tem as páginas, e o resto fica fora dela.

```text
app/          os endereços do site: cada pasta é uma página, com o estilo só dela
features/     as peças de cada assunto: recados, comunidades, fotos...
components/   as peças que todo assunto usa: a moldura da página, a caixa de diálogo...
lib/          funções que todo assunto usa: ler um formulário, abrir um mapa, ouvir o Tempo real
server/       a conversa com os serviços, que nunca chega ao navegador
i18n/         os idiomas e o fuso horário
```

As pastas entre parênteses, como `app/(communities)`, só juntam páginas parecidas: elas não aparecem no endereço. Dentro de um assunto o import é relativo; de um lugar para outro, começa com `@/`.

## Licença

[MIT](LICENSE): use, copie e mude à vontade, mantendo o aviso de autoria. O nome e a marca Orkut são do Google e não fazem parte da licença.
