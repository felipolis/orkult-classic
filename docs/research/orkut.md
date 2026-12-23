# Orkut 2007–2008: mapeamento de funcionalidades

> Pesquisa feita em 2026-12-09 para o **Orkult**, um clone fiel de homenagem ao Orkut dessa época.
> Cada afirmação importante traz uma tag:
> **[oficial]** = Google/orkut: blog oficial (en.blog.orkut.com, blog.orkut.com), Central de Ajuda, termos, HTML/CSS e imagens servidos pelo próprio orkut, tudo lido no Wayback Machine;
> **[reportado]** = imprensa, trabalhos acadêmicos ou terceiros;
> **[inferência]** = conclusão nossa, mínima e sinalizada;
> **NÃO CONFIRMADO** = procuramos e não achamos fonte. Não implementar como fato.
>
> A data entre parênteses é a data da fonte ou do lançamento. O detalhe completo de cada tema, com todas as URLs, está em [`detalhes/`](detalhes/). As capturas de tela e imagens originais estão em [`referencias/`](referencias/) (uso local de estudo; não vão para o repositório público).

## Resumo

Entre 2007 e 2008 o Orkut teve **dois visuais**. Até o fim de agosto de 2007 estava no ar o layout original ("cyclops", azul-lavanda e em tabelas). De setembro de 2007 até o "Novo orkut" de outubro de 2009, o layout foi o **"castro"**: cabeçalho azul `#5888C6`, fundo `#D9E6F7`, três colunas e módulos brancos de cantos arredondados. É o visual que quase todo mundo lembra, e é o alvo do Orkult. **[oficial]** CSS arquivado e posts de 23–29/08/2007.

O login era só pela Conta do Google, o cadastro era aberto (o convite obrigatório acabou em out/2006) e a idade mínima era 18 anos. O núcleo do produto, estável nos dois anos, era: perfil com três abas (social, profissional, pessoal), amigos com níveis privados, recados, depoimentos que o dono aprova, mensagens privadas, fãs e karma (confiável, legal, sexy), visitantes do perfil, "sorte de hoje" e comunidades com fórum, enquetes e eventos.

Ao longo de 2008 o Orkut ganhou muita coisa: álbuns múltiplos, comentários e marcação em fotos, grupos de amigos, status, aplicativos OpenSocial (Brasil em jul/2008), perfil arrastável, eventos e chat integrado (nov/2008). Por isso **a data de referência do clone precisa ser fixada** (ver a próxima seção).

Os jogos que viraram febre (Colheita Feliz, Mini Fazenda, Café Mania) **são de 2009 em diante** e ficam fora. Em 2008 os apps eram coisas como BuddyPoke, iLike, BuboMe e TypeRacer.

## Data de referência

O menu, a home e o perfil mudam várias vezes dentro de 2007–2008. O clone precisa congelar uma data.

| Opção                         | O que entra                                                                                                                                        | O que fica fora                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **A. Fim de 2007** (dez/2007) | Castro recém-lançado, atualizações dos amigos, recados com foto/HTML, álbum único de 100 fotos, privacidade amigos/todos, 10 visitantes, enquetes  | Álbuns múltiplos, grupos de amigos, status, apps, perfil arrastável, comentários e marcação em fotos, eventos, chat |
| **B. Fim de 2008** (dez/2008) | Tudo de A + álbuns, fotos comentadas e marcadas, grupos de amigos, status, apps e joguinhos da época, eventos, chat integrado, "ver esta conversa" | Novo orkut (2009), jogos 2009+                                                                                      |

**Decidido em 2026-12-09: B (dez/2008).** É a fase mais completa do castro, a única com "joguinhos" (apps) e a mais bem documentada em capturas de tela oficiais (perfil, recados, fotos, busca, eventos e apps são todas de 2008).

---

## Linha do tempo (2006 → 2009)

| Data                | Mudança                                                                                                                                                                           | Fonte                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| ~set/2005           | Login passa a exigir Conta do Google                                                                                                                                              | [oficial] Ajuda                         |
| 22/04/2006          | Visualizações do perfil e últimos 5 visitantes                                                                                                                                    | [reportado]                             |
| ~20/10/2006         | Fim do convite obrigatório (consolidado em nov/2006)                                                                                                                              | [reportado] + [oficial] página de login |
| nov/2006            | Integração com o Google Talk (fora da página: presença e aviso de recado no cliente Talk)                                                                                         | [reportado] + [oficial] Ajuda 2007      |
| jan/2007            | Recados por SMS (Claro, depois outras operadoras BR)                                                                                                                              | [oficial]                               |
| fev/2007            | Vídeos favoritos (YouTube/Google Video)                                                                                                                                           | [oficial]                               |
| abr/2007            | Enquetes em comunidades                                                                                                                                                           | [oficial]                               |
| mai–jul/2007        | Feeds no perfil (até 5 URLs)                                                                                                                                                      | [oficial]                               |
| 01/08/2007          | Configurações reorganizadas em abas                                                                                                                                               | [oficial]                               |
| 08–10/08/2007       | Recados com foto, HTML e vídeo; recorte da foto de perfil                                                                                                                         | [oficial]                               |
| 20/08/2007          | Comunidades em comum                                                                                                                                                              | [oficial]                               |
| 23/08 → ~01/09/2007 | **Redesign "castro"**, liberado aos poucos                                                                                                                                        | [oficial]                               |
| 31/08/2007          | +5 idiomas indianos (17 no total)                                                                                                                                                 | [oficial]                               |
| 05/09/2007          | **Atualizações dos amigos** na home                                                                                                                                               | [oficial]                               |
| ~19/09/2007         | Álbum: 12 → 25 fotos                                                                                                                                                              | [oficial]                               |
| out/2007            | Álbum: 100 fotos; responder recado; fim da mensagem para todos os amigos; comunidade pode ocultar fórum/enquetes/eventos; login vai para a página do Google (entre 08/08 e 20/10) | [oficial]                               |
| 01/11/2007          | Abertura a desenvolvedores (OpenSocial, sandbox)                                                                                                                                  | [oficial]                               |
| 14/11/2007          | 10 visitantes recentes (antes 5)                                                                                                                                                  | [oficial]                               |
| 28/11/2007          | Aviso de recado novo em qualquer página                                                                                                                                           | [oficial]                               |
| 03–10/12/2007       | Privacidade amigos/todos para fotos, vídeos, depoimentos, recados e feeds                                                                                                         | [oficial]                               |
| 06–07/12/2007       | Notícias na comunidade; política "Keeping orkut Beautiful"                                                                                                                        | [oficial]                               |
| 14/12/2007          | Encontrar amigos pelo Gmail                                                                                                                                                       | [oficial]                               |
| 19–20/12/2007       | Worm de recados "2008 vem aí…" (~650 mil contas)                                                                                                                                  | [oficial] + [reportado]                 |
| 02/01/2008          | "Denunciar spam" em recados e comunidades                                                                                                                                         | [oficial]                               |
| 04/01/2008          | Álbuns múltiplos                                                                                                                                                                  | [oficial]                               |
| 08/02/2008          | Comunidades privadas                                                                                                                                                              | [oficial]                               |
| 12/02/2008          | 1.000 fotos e envio múltiplo                                                                                                                                                      | [oficial]                               |
| 18/02/2008          | Níveis de amizade viram **grupos de amigos** (até 30)                                                                                                                             | [oficial]                               |
| 14/03/2008          | Encontrar amigos por Yahoo, Hotmail e AOL                                                                                                                                         | [oficial]                               |
| 27/03/2008          | Filtrar atualizações por grupo                                                                                                                                                    | [oficial]                               |
| 16–17/04/2008       | Apps na Índia; m.orkut.com                                                                                                                                                        | [oficial]                               |
| 28/04/2008          | Privacidade "amigos de amigos"                                                                                                                                                    | [oficial]                               |
| ~30/04/2008         | 10.000 fotos e reordenar fotos                                                                                                                                                    | [oficial]                               |
| 06/05/2008          | Comentários em fotos                                                                                                                                                              | [oficial]                               |
| 08/05/2008          | **Status** no perfil                                                                                                                                                              | [oficial]                               |
| 02/06/2008          | Temas (só Índia)                                                                                                                                                                  | [oficial]                               |
| 05/06/2008          | Comunidades validadas por domínio de e-mail                                                                                                                                       | [oficial]                               |
| ~10/06/2008         | Marcação de pessoas em fotos; fotos sem limite                                                                                                                                    | [oficial]                               |
| 23/06/2008          | Perfil com módulos arrastáveis; apps opcionais no perfil                                                                                                                          | [oficial]                               |
| 25/06/2008          | Status e depoimentos nas atualizações; "esconder atualizações"                                                                                                                    | [oficial]                               |
| 10/07/2008          | Teclas de acesso (alt+shift+h/p/s/b/c/l)                                                                                                                                          | [oficial]                               |
| 10–14/07/2008       | **Apps no Brasil** (~20 em português)                                                                                                                                             | [reportado]                             |
| 25/07/2008          | Filtros de busca                                                                                                                                                                  | [oficial]                               |
| 07/08/2008          | Gestão mundial do Orkut passa ao Google Brasil (BH)                                                                                                                               | [reportado]                             |
| 12–18/08/2008       | Tema "Time Brasil" (Olimpíadas)                                                                                                                                                   | [oficial]                               |
| 25/09/2008          | Novo visual dos e-mails                                                                                                                                                           | [oficial]                               |
| 16/10/2008          | "Exibir essa conversa" nos recados                                                                                                                                                | [oficial]                               |
| 17/10/2008          | Nova página de fotos com aba "fotos comigo"                                                                                                                                       | [oficial]                               |
| 22/10/2008          | Filtro de segurança (Safety Filter)                                                                                                                                               | [oficial]                               |
| 28/10/2008          | Diretório de apps com "apps dos amigos"; mais de 600 apps                                                                                                                         | [oficial]                               |
| 10/11/2008          | **Eventos**                                                                                                                                                                       | [oficial]                               |
| 19–20/11/2008       | **Chat integrado** (liberado aos poucos)                                                                                                                                          | [oficial]                               |
| 26–28/11/2008       | Álbum compartilhado com amigos selecionados ou por e-mail                                                                                                                         | [oficial]                               |
| 27/10/2009          | Novo orkut (fora do escopo)                                                                                                                                                       | [reportado]                             |

---

## 1. Conta, cadastro e login

Detalhe: [`detalhes/01-conta-perfil.md`](detalhes/01-conta-perfil.md).

- **Login só com Conta do Google** (e-mail qualquer, não precisava ser Gmail). [oficial] Termos pt-BR 2007/2008: "É necessário ter uma conta do Google para usar o orkut."
- **Cadastro aberto:** link **"ENTRE JÁ"** ("JOIN NOW") na página de login [oficial, Ajuda pt-BR 12/2007]. Fluxo: entrar com a Conta do Google, ou criar uma (senha de no mínimo 8 caracteres, captcha "word verification", e-mail de verificação), e então "criar seu perfil do orkut". [oficial]
- **Telas do cadastro do perfil:** dados básicos → captcha + aceite dos termos → social → interesses → contato → foto (jpg/gif/png até 500 KB) → profissional → pessoal. [reportado, 2006] Se essa sequência valia igual em 2007–2008: NÃO CONFIRMADO.
- **Idade mínima: 18 anos.** [oficial] Termos pt-BR 2007 e 2008, Community Standards 2007.
- **Página de login 2008** (google.com/accounts/ServiceLogin?service=orkut) [oficial, inglês]:
  - à esquerda, logo e as três linhas "**Connect** with friends and family using scraps and instant messaging", "**Discover** new people through friends of friends and communities", "**Share** your videos, pictures, and passions all in one place", com a palavra-chave em magenta `#B11E89`;
  - à direita, caixa `#E8EEFA` de 264px: Email, Password, "Remember me on this computer.", "Sign in", "I cannot access my account", "Not a member yet? JOIN NOW";
  - rodapé "©2008 Google - About Orkut - Safety Center - Privacy - Terms".
  - Em pt-BR, confirmados só **"ENTRE JÁ"** e **"Salvar as minhas informações"** (o "remember me") [oficial]. O texto das três linhas em português: NÃO CONFIRMADO.
- **Login 2007** (antes de out/2007, `GLogin.aspx`): texto institucional, mosaico de 11 rostos "who do you know?" (aposentado em 01/10/2007) e iframe de login do Google. [oficial]
- **Senha:** recuperação e troca pela Conta do Google ("I cannot access my account"). [oficial]
- **Excluir conta:** configurações → aba **geral** → "excluir minha conta do orkut" → página "Excluir orkut" da Conta do Google, com senha. Concluído em até 48 h. As comunidades do usuário ficam sem dono. [oficial]
- **E-mails secundários:** precisavam ser verificados (aviso na home), com visibilidade própria ("só eu" …). [oficial]
- **Limites anti-abuso:** captcha ao convidar e ao criar comunidade; espera de alguns minutos antes do 5º recado seguido para a mesma pessoa; intervalo mínimo entre tópicos; bloqueio de ~15 min para tráfego automatizado; limite diário para adicionar amigos e convidar (número NÃO CONFIRMADO). [oficial]

## 2. Página inicial (home)

Referência visual: captura oficial pt-BR de ago/2007, [`referencias/telas/002_new-homepage-pt.png`](referencias/telas/002_new-homepage-pt.png) (prévia do castro, vista e conferida).

- **Cabeçalho:** logo "orkut BETA" | **Início | Página de recados | Amigos | Comunidades** … **Sair** e a busca "pesquisa do orkut". Em 2008 entram **Perfil** (depois de Início) e o e-mail do usuário ao lado de Sair. [oficial, capturas ago/2007 e ago/2008]
- **Coluna esquerda:** foto, nome, "masculino, casado(a)", cidade; "editar perfil"; menu (ver §15.4).
- **Centro, módulo de boas-vindas** [oficial, captura ago/2007]:
  - "**Bem-vindo(a), Nome**" (Tahoma, grande);
  - contadores: **recados · fotos · fãs · mensagens**, cada um com ícone e número;
  - "**Visualizações de seu perfil:** Desde fev. 2006: 361 , Semana passada: 69 , Ontem: 34";
  - "**Seus visitantes recentes:**" nomes em link separados por vírgula (5 até 13/11/2007, 10 depois);
  - "**Sorte de hoje:**" uma frase aleatória;
  - caixas amarelas de aviso ("**Dica:**" em vermelho; "Uma comunidade foi transferida para você. **Aceitar ou recusar esta transferência**").
- **"próximos aniversários"**: foto, nome e data. Em 28/09/2007 voltou para cima das atualizações. [oficial]
- **Atualizações dos amigos** (desde 05/09/2007): fotos novas, vídeos, mudanças no perfil (endereço, filmes favoritos, relacionamento…), e de jun/2008 em diante depoimentos recebidos e status. Opção de tirar da home; link "atualizações" no menu. [oficial]
- **Coluna direita:** "**meus amigos (N)**" em grade 3×3 (9 amigos, com "Nome (nº de amigos)"; os que entraram recentemente primeiro) e "**minhas comunidades (N)**" em grade 3×2 (ordem aleatória se houver mais de 12), cada uma com "ver todos" e "gerenciar". [oficial]
- **Outros blocos:** "convidar amigos" (out/2007), "achar amigos" com botão "localizar" (dez/2007), "verificar estes e-mails", alerta de recado novo (nov/2007). [oficial]
- Se a home de 2008 manteve "Sorte de hoje" e os contadores: provável, mas NÃO CONFIRMADO (não há captura da home de 2008).

## 3. Perfil

Referência visual: perfil próprio com tema "Time Brasil", ago/2008, [`referencias/telas/038_Picture_1.png`](referencias/telas/038_Picture_1.png) (estrutura conferida; as cores são do tema).

- **Módulo do perfil (2008)** [oficial]:
  - nome grande e trilha "Início > Meu perfil";
  - "**Defina seu status aqui**" + editar (status desde mai/2008);
  - "**Quem vê meu perfil assim?**" com select ("só eu" …);
  - contadores: **recados · fotos · vídeos · fãs · fotos comigo**, e o karma **confiável · legal · sexy**, cada um com 3 ícones;
  - tabela em linhas alternadas com rótulo à direita: **idade:**, **aniversário:**, **local:**, **relacionamento:** …;
  - link "**ver perfil inteiro**".
- **Módulos abaixo (2008):** "minhas fotos recentes (N)" (8 fotos), "meus vídeos recentes (N)" (4 vídeos), módulos de apps recolhíveis com ▼/▶, arrastáveis desde 23/06/2008. **Depoimentos** aceitos no fim do perfil. [oficial]
- **Abas de "editar perfil"** [oficial, captura jun/2008 em inglês]: **general | social | contact | professional | personal** (+ "themes", só na Índia). Em pt-BR, "social", "profissional" e "pessoal" são confirmados por fontes acadêmicas de 2007 [reportado]; "geral" e "contato": NÃO CONFIRMADO.
- **Campos** (lista mais completa: monografia de 2006 e dissertações de 2007–2009 [reportado]; nomes literais e opções dos menus: NÃO CONFIRMADO):
  - **geral/básico:** nome, sobrenome, sexo, relacionamento, aniversário (dia/ano com visibilidade própria), cidade, estado, CEP, país, idiomas, "interessado em" (amigos, companheiros de atividades, contatos profissionais, namoro);
  - **social:** filhos, etnia, religião, visão política, humor, orientação sexual, estilo, fumo, bebo, animais de estimação, moro, cidade natal, página da web, **quem sou eu** (até 4 mil caracteres [reportado]), paixões, esportes, atividades, livros, músicas, programas de TV, filmes, comidas;
  - **contato:** e-mail principal e secundários, telefone, endereço, MI [oficial: campos com ícone de chave];
  - **profissional:** escolaridade, escola, faculdade, diploma, profissão, setor, empresa, cargo, descrição do trabalho, e-mail e telefone do trabalho, habilidades, interesses;
  - **pessoal:** altura, olhos, cabelo, tipo físico, arte no corpo, aparência (de "beauty contest winner" a "mirror-cracking material" [oficial]), "o que mais chama atenção em mim", "do que mais gosto em mim", "o que me atrai", "o que não suporto", "par perfeito", "o primeiro encontro ideal", "com os relacionamentos anteriores aprendi", "cinco coisas sem as quais não consigo viver", "no meu quarto você encontra" (até mil caracteres [reportado]). Serve para paquera: crush-list, hot-list e cantadas. [oficial]
- **Visibilidade por campo:** ícone de chave com "só eu / amigos / amigos dos amigos / todos". [oficial]
- **Foto do perfil:** jpg/gif/png até 500 KB, recorte depois do envio (ago/2007), borda esmaecida. Proibido nudez e celebridades. [oficial]
- **Outros blocos:** feeds (até 5), vídeos favoritos, lista de presentes (wishlist), medalha "orkut-certified". [oficial]

## 4. Fãs, karma e visitantes

- **Karma** (a Ajuda pt-BR escreve "**carma**", seção "Fãs, carma e cantadas") [oficial]:
  - **confiável** = smiley amarelo; **legal** = cubo de gelo azul; **sexy** = coração vermelho;
  - avalia-se na página de amigos, clicando nos ícones ao lado de cada amigo, sem botão de salvar;
  - anônimo; aparece no perfil só com **3 ou mais avaliadores**; o hover mostra a média em %;
  - ícones com estados ligado / meio / desligado, em tiras de 3 [oficial, imagens arquivadas]. A escala exata da nota: NÃO CONFIRMADO.
- **Fã:** estrela ao lado do nome na lista de amigos (cinza → amarela). Só se pode ser fã de amigo. A lista de fãs é aleatória. Não dá para remover um fã sem desfazer a amizade. [oficial]
- **Visitantes:** os últimos 5 (10 a partir de 14/11/2007), atualizados uma vez por dia, com opção de não aparecer (e não ver), na aba de privacidade. [oficial]

## 5. Amigos

Detalhe: [`detalhes/02-social.md`](detalhes/02-social.md).

- **Pedido de amizade** com confirmação; expira em 30 dias. E-mail "<Nome> has requested to be your friend on orkut", com confirmar/recusar. [oficial + reportado]
- **Níveis de amizade** (até 18/02/2008): não conheço pessoalmente, conhecido, amigo (padrão), bom amigo, melhor amigo. Privados. Rótulos pt-BR literais: NÃO CONFIRMADO. [oficial]
- **Grupos de amigos** (18/02/2008 em diante): até 30, privados, os níveis antigos viram grupos; escolhe-se o grupo ao aceitar um amigo; mensagem para um grupo; filtro das atualizações por grupo. [oficial]
- **Página Amigos:** lista em ordem alfabética, 20 por página (2006), com ações por amigo (nível/grupo, fã, karma, editar, excluir). [oficial]
- **Limite de 1.000 amigos.** [reportado] Sem fonte oficial.
- **Amigos em comum** e **comunidades em comum** (ago/2007). [oficial]
- **Listas** (página "listas"): **favoritos/preferidos** (bookmarks), **ignorados** (ignore-list, bloqueia recados, mensagens, convites, pedidos e depoimentos), **crush-list** e **hot-list** (rótulos pt-BR "Paqueras" e "Gatos e gatas" [reportado, 2006]). Regra do crush revelado só quando é mútuo: [reportado], NÃO CONFIRMADO em fonte oficial.
- **Cantada (teaser):** e-mail com frase pronta ou própria, via "mais" > "enviar cantada". [oficial]
- **Menu "mais »" no perfil de outra pessoa:** enviar mensagem, enviar cantada, favoritos, crush-list, hot-list, ignorar, denunciar abuso. [oficial, ago/2007]
- **Convidar e importar:** convite por e-mail com captcha (vários de uma vez); "achar amigos" pelo Gmail (dez/2007), Yahoo, Hotmail, AOL (mar/2008), rediff, mail.ru. [oficial]
- "view network" (página de rede com cores) existia em 2006; conteúdo e a trilha "você → A → B": NÃO CONFIRMADO.

## 6. Recados (página de recados)

Referência visual: out/2008, [`referencias/telas/047_Picture_2.png`](referencias/telas/047_Picture_2.png) (conferida).

- **Layout** [oficial, out/2008]: duas colunas (sem a direita). Caixa "digite o texto ou cole HTML (HTML apenas para amigos)" com **enviar recado · visualizar · adicionar foto** e "dicas de recados". Abaixo: "**Minha página de recados (N)**", "todos podem enviar recados - alterar configurações", "excluir recados selecionados", "denunciar spam", select "**Ver 10 recados**", "Selecionar: Todos, Nenhum" e a paginação "primeira | < anterior | próxima > | última".
- **Cada recado:** caixa de seleção, foto, "**Nome:**", texto, hora "16:29 (2 minutos atrás)", "apagar", "**Responder**" e "**Exibir essa conversa**" (16/10/2008, abre um diálogo "Minha conversa com Nome"). [oficial]
- **Limite: 1024 caracteres.** [oficial, Ajuda pt-BR 10/2007]
- **Formatação:** antes de ago/2007, só texto colorido e smileys via "dicas de formatação". A sintaxe usava colchetes ([i][/i] e afins) [reportado]. A lista exata de tags, cores e smileys: NÃO CONFIRMADO. Smileys comuns em uma amostra oficial de recados: "[:p]", "=]", "=)", ":)". [oficial, jan/2008]
- **Conteúdo elaborado** (ago/2007): foto (envio ou URL, guardada no Picasa), HTML, embed do YouTube e slide.com, **só entre amigos**. Imagens .jpeg/.gif/.png/.bmp. Quebra de linha vira `br`. Erro: "Este recado com conteúdo elaborado não foi postado". [oficial]
- **Apagar:** o dono apaga do próprio scrapbook; o autor apaga o que escreveu; apagar em lote. [oficial]
- **Quem pode escrever:** amigos / amigos dos amigos / todos. **Quem pode ver:** amigos ou todos (dez/2007), + amigos dos amigos (abr/2008). [oficial]
- **Anti-spam:** "denunciar spam" (jan/2008); espera antes do 5º recado seguido; pasta "spam" no menu (2008). [oficial]
- **Notificações:** e-mail e SMS de recado novo; aviso dentro do site (nov/2007). [oficial]
- **Recado para todos os amigos:** não era recurso oficial (só ferramentas de terceiros). [reportado] **Recado privado:** só no Novo orkut (fora).
- **Como ficou no Orkult (etapa 4, dez/2026).** Seguido da captura: tudo do layout acima, menos "adicionar foto" (etapa 6), "alterar configurações" e "denunciar spam" (etapa 13). Inferido, sem fonte:
  - **Cores:** as 18 de [aqua] a [yellow] vêm de um post de blog de 2007 [reportado]. **[b] e [u]** seguem o [i] reportado. **Carinhas:** os nove códigos ([:)], [;)], [:D], [:P], [:(], [:o], [:x], [8)], [/)]) imitam os que as pessoas digitavam; as imagens são nossas (Google Flow, Nano Banana 3).
  - **Tamanhos da página:** só "Ver 10 recados" aparece na captura; 20 e 30 são inferidos.
  - **Hora:** a captura mostra "16:29 (2 minutos atrás)" e "13 out (3 dias atrás)". Depois de 30 dias, só a data.
  - **Pausa depois de 4 seguidos:** 5 minutos. A fonte diz só "alguns minutos".
  - **Pergunta antes de apagar**, "Conversa entre A e B" (quem vê a conversa de outros) e a página "dicas de recados" com a lista de códigos.
  - **Recado de quem você ignora:** chega, mas só o autor o vê, e não conta nem gera e-mail. Assim ninguém descobre que é ignorado.

## 7. Depoimentos e mensagens

- **Depoimentos:** só entre amigos; "criar depoimento" sob a foto; até 1024 caracteres; o destinatário **aceita ou recusa** antes de aparecer; ninguém edita; os dois lados podem remover; aparecem no fim do perfil; página com "escritos por mim" e "escritos sobre mim"; aviso por e-mail. [oficial]
- **Mensagens:** canal privado, separado dos recados. Enviadas pelo "mais" do perfil ou por "mensagens" → escrever; podiam ir a quem não é amigo; contador de não lidas. Mensagem para todos os amigos removida em 11/10/2007 (passou a ser por grupo). Mensagem para todos os membros de uma comunidade: só em comunidade moderada, com o dono habilitando e menos de 1.000 membros. Pastas e limite de caracteres: NÃO CONFIRMADO. [oficial]

## 8. Comunidades

Detalhe: [`detalhes/03-comunidades-midia.md`](detalhes/03-comunidades-midia.md).

- **Escala:** mais de 45 milhões em mar/2008, 40,46 milhões em português. A maior: "Eu amo a minha MÃE!" (3,9 milhões). [oficial]
- **Criar:** "Comunidades" → "Criar": nome, descrição, **categoria**, **idioma**, **país**, foto, tipo (pública ou moderada), captcha. Campos exatos e ordem: NÃO CONFIRMADO. [oficial + reportado]
- **Categorias:** 28 (mar/2008). Confirmadas em inglês [oficial]: Individuals, Other, Alumni & Schools, Music, Recreation & Sports, Romance & Relationships, Family & Home, Activities, Fashion & Beauty, Science & History. Em pt-BR só duas aparecem literalmente: "Esportes e Lazer" [oficial, captura nov/2008] e "Cidades e Bairros" [reportado]. Lista completa e os outros nomes em português: NÃO CONFIRMADO.
- **Página da comunidade** (recorte de out/2008) [oficial]: esquerda com foto, nome, "(N membros)", menu **fórum · enquetes · eventos · membros** e "denunciar abuso"; centro com trilha "Início > Comunidades > Categoria > Nome" e tabela "descrição:" …; ação "**participar**". Blocos completos, coluna direita, página do fórum e do tópico: NÃO CONFIRMADO (sem captura).
- **Seções:** fórum, enquetes (abr/2007) e eventos; o dono pode desligar ou ocultar cada uma (out/2007). "Notícias" do Google na comunidade (dez/2007). [oficial]
- **Papéis:** dono e moderadores (até **10** [oficial, Ajuda pt-BR 03/2008]), "conceder/revogar privilégios de moderador", transferência de posse (a home mostra "Aceitar ou recusar esta transferência" [oficial, captura 2007]), comunidade sem dono quando o dono sai do orkut. Remover e banir membros, apagar todos os posts de um membro, comunidades relacionadas (até 9) e mensagens anônimas: Ajuda de 2008 [oficial]. Co-donos: só o título, na Ajuda de out/2008. Ver [`detalhes/12-auditoria-2008.md`](detalhes/12-auditoria-2008.md).
- **Moderada:** entrar exige aprovação do dono. **Privada** (08/02/2008): conteúdo só para membros. **Validada** (jun/2008): só e-mails de um domínio. [oficial]
- **Limite de 1.000 comunidades por usuário:** NÃO CONFIRMADO (nenhuma fonte; a imprensa de 2008 diz "quantas quiser").
- **Spam:** qualquer membro pode "denunciar spam" em tópicos (jan/2008). [oficial]

## 9. Fotos e vídeos

Referência visual: out/2008, [`referencias/telas/042_Picture_5.png`](referencias/telas/042_Picture_5.png).

- **Limite de fotos:** 12 (até set/2007) → 25 → 100 (out/2007) → 1.000 (fev/2008) → 10.000 (abr/2008) → sem limite (jun/2008). [oficial]
- **Álbuns** (04/01/2008): título, descrição, capa, reordenar fotos arrastando (abr/2008). Página "Fotos" (out/2008): abas "**minhas fotos**" e "**fotos comigo**", botão "**Criar novo álbum**", lista "Álbuns (N)" com "Ver álbum | Adicionar mais fotos | Editar álbum | Excluir álbum". Envio múltiplo (fev/2008). [oficial]
- **Legendas** (sempre), **comentários** (06/05/2008; o autor ou o dono removem), **marcação** de amigos (10/06/2008; e-mail ao marcado, "excluir marcação", desativável). [oficial]
- **Privacidade:** amigos/todos (dez/2007); por álbum com amigos selecionados (26/11/2008) ou por e-mail para quem não tem orkut (28/11/2008). [oficial]
- **Vídeos favoritos** (fev/2007): colar a URL do YouTube ou Google Video, título e descrição; botão do orkut no YouTube (jun/2008). Limite: NÃO CONFIRMADO. [oficial + reportado]

## 10. Busca

- Caixa "pesquisa do orkut" no cabeçalho. Resultados com abas **todos os resultados | usuários | comunidades | tópicos**, "Resultados 1 - 12 de …", paginação numerada. [oficial, captura nov/2008]
- Amigos e amigos de amigos primeiro (set/2007); "você quis dizer" e localização do perfil (mar/2008). [oficial]
- **Filtros** (25/07/2008), na coluna direita: tipo, local, idioma; para pessoas também gênero, idade, relacionamento, filhos, orientação sexual; para comunidades, categoria. Link do filtro de segurança e módulo "publicidade". [oficial]

## 11. Aplicativos e jogos (OpenSocial)

Detalhe: [`detalhes/04-apps-visual-timeline.md`](detalhes/04-apps-visual-timeline.md).

- **Datas:** sandbox para desenvolvedores em 01/11/2007; Índia em 16/04/2008; **Brasil em 10–14/07/2008** (~20 apps em português). [oficial + reportado]
- **Funcionamento:** "adicionar apps" → diretório → página do app → "Add to my profile" + "Add Application"; o usuário dá permissão de acesso ao perfil; até **25 apps**; aparecem no menu esquerdo (seção "Apps" com "editar", "mais »") e, se quiser, como módulo no perfil (até 3 antes de 23/06/2008, depois livre e arrastável); visão "perfil" (pequena) e "canvas" (página cheia, 2 colunas); ícones de configurar e remover; "denunciar abuso"; amigos interagem com o app no seu perfil. Texto exato da tela de permissão: NÃO CONFIRMADO. [oficial]
- **Diretório** (out/2008): busca, "mais popular" com estrelas de nota, "aplicativos dos meus amigos", "adições mais recentes"; mais de 600 apps. [oficial]
- **Apps confirmados até 2008:** PhotoAttack, Hangout, Crazy Story Game, go4it, iRead, Viibee, TypeRacer, ReadingSocial, myHangman, iPoke, Teen Patti, iLike, BuboMe, Joga TV, **BuddyPoke** (citado pelo blog em nov/2008), iFan, Emote!, CineFlip, Kayak, Traveler IQ, S.O.S. Santa Catarina. [oficial] Ranking dos mais populares: NÃO CONFIRMADO.
- **"Pergunte aos amigos" (Ask Friends, nov/2007):** recurso do próprio orkut, não app. Ligado em "add stuff" e aberto pelo menu da esquerda (quadrado verde com "?", depois de "events"); no perfil de um amigo, o link só aparece se ele perguntou algo. A pergunta leva um marcador, sugerido ou próprio, e vai "among friends" (o Orkut escolhe pelo histórico de respostas e pelos interesses; os outros amigos também podem responder) ou a "individual friends" (só os escolhidos veem). As respostas ficam juntas, com um clique para agradecer. [oficial: [blog, 05/11/2007](https://arquivo.pt/noFrame/replay/20081023122556/https://en.blog.orkut.com/2007/11/ask-friends-share-plan-communicate-with.html); reportado: [Google Operating System](http://googlesystem.blogspot.com/2007/11/orkuts-application-for-asking-questions.html)]
  - **Só em inglês:** em 2007 funcionava com o site em inglês, e não aparece nas capturas pt-BR de dez/2008. O nome e os textos em português do Orkult são nossos. Limites, avisos e o desenho da página: NÃO CONFIRMADO.
- **Fora do escopo (2009+):** Colheita Feliz, Mini Fazenda, Café Mania, MegaCity, GolMania, Vila Mágica. Nenhum indício antes de 2009. [reportado]
- **Para o Orkult** [inferência]: os apps de terceiros não podem ser copiados. O clone precisa de uma plataforma de apps no mesmo formato (diretório, permissão, visões perfil/canvas) e **jogos próprios** que ocupem esse lugar.

## 12. Eventos, status e chat (2008)

- **Status** (08/05/2008): "Defina seu status aqui" sob o nome; aparece nas atualizações dos amigos (25/06/2008). [oficial]
- **Eventos** (10/11/2008): título, data, hora, local com mapa, detalhes, imagem, convidados; privacidade aberto/público/privado; página do evento com "proprietário:", "privacidade:", "data:", "hora:", "onde:", "detalhes:", fotos do evento e convidados (eu / confirmados / não responderam); "convidar para um evento" no perfil de um amigo; "eventos **novo!**" no menu. [oficial + reportado]
- **Chat integrado** (19–20/11/2008, liberado aos poucos): janelas no canto inferior direito que continuam abertas ao navegar; lista montada sozinha (melhores amigos, quem recebeu recados, amigos em comum), editável; fala com Google Talk e Gmail; presença **disponível / ausente / ocupado / off-line** (bolinhas verde, laranja, vermelha, cinza) ao lado do nome; "Responder com bate-papo" nos recados. [oficial + reportado]
- **Antes de nov/2008:** só a integração externa com o Google Talk (presença na lista de amigos e aviso de recado no cliente Talk). [oficial]

## 13. Configurações e privacidade

- **Abas:** **geral** (idioma, "excluir minha conta do orkut", filtro de segurança, versão leve, o que mostrar no perfil), **privacidade**, **notificações**, **celular** (SMS), **Google Talk**. Em pt-BR, "geral" é oficial; "privacidade" e "Google Talk", reportados; os outros: NÃO CONFIRMADO. [oficial + reportado]
- **Privacidade:** ver §3 (chave por campo), §6 (recados), §9 (fotos). Também: ocultar visitantes, esconder as próprias atualizações (mar e jun/2008), desativar marcação em fotos (jun/2008). [oficial]
- **Notificações por e-mail:** recado, pedido de amizade, amizade aprovada (desligado por padrão desde out/2007), convite de comunidade, depoimento, fã, crush e cantada, marcação em foto, eventos. [oficial]
- **SMS (Brasil):** número 67588, comandos `ativar`, `desligar`, `recado <nome> <mensagem>`, `info <nome>`. [oficial, Ajuda pt-BR 10/2007]
- **Idiomas:** 12 até ago/2007, 17 depois; trocar em configurações > geral; link "orkut in english" no rodapé. [oficial]
- **Temas:** em 2007–2008, só na Índia (Diwali 2007, galeria em jun/2008) e o tema "Time Brasil" no Brasil (ago/2008). O castro azul padrão chamava-se "Orkut Blue" no seletor. [oficial] **Para o Orkult** [inferência]: sem galeria de temas, no máximo o "Time Brasil".

## 14. Moderação e segurança

- **Política** ("Keeping orkut Beautiful", dez/2007; "Estatuto da comunidade"): proíbe discurso de ódio, ameaças, pornografia infantil, nudez frontal, atividades ilegais, perfis que imitam pessoas reais, spam e automação. Pode levar a suspensão ou exclusão. Mensagem de perfil removido: "Your profile has been deleted…". [oficial]
- **"Denunciar abuso"** no perfil (pelo "mais") e na comunidade. **"Denunciar spam"** em recados e tópicos (jan/2008). [oficial]
- **Filtro de segurança** (out/2008): esconde fotos e resultados marcados "inseguros" atrás de um ícone, com aviso; desligável em configurações > geral. [oficial]
- **Brasil:** ação do MPF (2006), SaferNet, TAC de 02/07/2008 na CPI da Pedofilia (retenção de dados por 6 meses, filtro de imagens, canal de denúncia com link permanente nas páginas). [reportado] **Para o Orkult** [inferência]: o link permanente de denúncia faz parte do visual de 2008.
- **Worms:** recado XSS de 19/12/2007 ("2008 vem aí…", ~650 mil contas) e "Scrapkut" (fev/2008). Para o clone, servem de alerta: sanitizar o HTML dos recados. [oficial + reportado]

---

## 15. Visual: layout "castro"

Detalhe: [`detalhes/04-apps-visual-timeline.md`](detalhes/04-apps-visual-timeline.md) §4 e [`detalhes/06-referencias-visuais.md`](detalhes/06-referencias-visuais.md).

### 15.1 Fontes e cores (CSS `base037.css` e `castroskin018.css`, out/2008) [oficial]

| Elemento                       | Valor                                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| Fonte do corpo                 | Verdana, Arial, sans-serif, 12px                                                                    |
| Títulos (h1 / h2)              | Tahoma 24px normal / Tahoma 15px                                                                    |
| Datas                          | 10px `#979797`, minúsculas                                                                          |
| Fundo da página                | `#D9E6F7`                                                                                           |
| Cabeçalho                      | `#5888C6` + `header_bg.png` (brilho branco translúcido), 32px                                       |
| Módulos                        | brancos, cantos arredondados em PNG (`box_*.png`, um canto de raio grande no módulo de boas-vindas) |
| Linhas alternadas              | `#DDEEFF` / `#EFF7FF`                                                                               |
| Links / hover                  | `#02679C` / `#00344F` sublinhado                                                                    |
| Destaque                       | `#C61E99`; obrigatório `#C40098`; hoje no calendário `#AE0A84`                                      |
| Texto dos botões do menu       | `#314973`                                                                                           |
| Abas                           | selecionada `#86A1C5` texto branco; não selecionada branca com borda `#ADC2DE`                      |
| Botões                         | cinza arredondado 18px; azul `#026CB4` 18px; azul grande `#628CCB` 33px                             |
| Logo                           | "orkut" magenta `#AD0782` com "BETA" vertical cinza, 80×31                                          |
| Cinza das células de miniatura | `#F0F0F0`                                                                                           |

### 15.2 Grade [oficial]

- `#container` com mínimo de 920px e máximo de 1003px, centralizado.
- `#lbox` (esquerda) **143px**: foto, nome, menu.
- `#mbox` (centro): margens de 151px à esquerda e 292px à direita.
- `#rbox` (direita) **284px**: amigos e comunidades.
- Páginas de 2 colunas (recados, fotos, apps) usam `#mboxfull`.

### 15.3 Rodapé [oficial, capturas]

- 2007: logo pequeno | Sobre o orkut | Novidades | Centro de segurança | Privacidade | Termos de uso | orkut in english | Ajuda | logo Google.
- 2008: logo | Sobre o orkut | Acesse orkut.com | Blog | Desenvolvedores | Centro de segurança | Privacidade | Termos de uso | orkut in english | Ajuda | logo Google.

### 15.4 Menu esquerdo (muda com a data) [oficial, capturas]

| Data                                  | Itens                                                                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ago/2007                              | editar perfil · **perfil · recados · álbum · vídeos** · (feeds/apps do usuário) · **feeds · listas · mensagens · depoimentos · configurações**                        |
| ago/2008                              | **perfil** (editar) · recados · fotos · vídeos · depoimentos · **Apps** (editar) … mais » · adicionar apps · listas · mensagens · atualizações · configurações · spam |
| out–dez/2008                          | igual a ago/2008 + **eventos** (depois de depoimentos) e o seletor de presença do chat ("disponível ▾") sob o nome                                                    |
| perfil de outra pessoa (2008, inglês) | chat · escrever depoimento · denunciar abuso · mais » · perfil · recados · fotos · vídeos · depoimentos · atualizações · eventos                                      |

Ícones (todos arquivados, ver [`referencias/layout/`](referencias/layout/)): perfil = pessoa amarela; recados = bloco com lápis; fotos = câmera; vídeos = filmadora; depoimentos = sol amarelo; eventos = calendário; listas = folha; mensagens = envelope; atualizações = casa com pessoa; configurações = chave inglesa; spam = envelope com círculo vermelho; adicionar apps = "+" verde. Comunidade sem foto = hexágono; pessoa sem foto = silhueta `#AEBAD1`.

### 15.5 Telas com captura oficial verificada

| Tela                                     | Data     | Arquivo                                                    |
| ---------------------------------------- | -------- | ---------------------------------------------------------- |
| Home (pt-BR)                             | ago/2007 | `referencias/telas/002_new-homepage-pt.png`                |
| Perfil próprio (pt-BR, tema Time Brasil) | ago/2008 | `referencias/telas/038_Picture_1.png`                      |
| Página de recados + conversa (pt-BR)     | out/2008 | `referencias/telas/047_Picture_2.png`                      |
| Fotos: álbuns e "fotos comigo" (pt-BR)   | out/2008 | `referencias/telas/042_Picture_5.png`, `043_Picture_6.png` |
| Diretório de apps (pt-BR)                | out/2008 | `referencias/telas/041_Picture_12.png`                     |
| Busca (pt-BR)                            | nov/2008 | `referencias/telas/057_Picture_3.png`                      |
| Comunidade, recorte deslogado (inglês)   | out/2008 | `referencias/telas/045_SUTA_orkut_community.JPG`           |
| Evento (inglês)                          | nov/2008 | `referencias/telas/en/081_Picture_1.png`                   |
| Perfil de amigo (inglês, tema Diwali)    | out/2008 | `referencias/telas/en/064_diwali-skin-for-blog.jpg`        |
| Editar perfil, aba temas (inglês)        | jun/2008 | `referencias/telas/en/059_Picture_6.png`                   |

**Sem captura (montar pelas regras do CSS e pelas descrições da Ajuda):** página da comunidade inteira, fórum, tópico, enquete, membros, página Amigos, depoimentos, mensagens, configurações, as abas de editar perfil, home de 2008, login em pt-BR.

### 15.6 Para o Orkult [inferência]

Medidas, cores e composição podem ser idênticas, mas os arquivos de imagem são do Google: o clone recria logo, ícones, molduras e sprites, sem copiar os originais. O logo diz "orkult" no mesmo estilo.

---

## 16. Fora do escopo (depois de 2008)

Novo orkut (out/2009, GWT/AJAX), recados privados, fim das mensagens, videochat, comentários inline e detecção de rostos em fotos (2009), galeria de temas geral (fev/2010), "curtir" (2011), worm "Bom Sabado" (2010), jogos 2009+ (Colheita Feliz etc.), fechamento (30/09/2014).

## Lacunas

1. **Rótulos pt-BR** de parte do menu, das abas de configurações e de editar perfil, dos níveis de amizade e das listas.
2. **Campos do perfil:** nomes literais e opções de cada menu suspenso (relacionamento, humor, estilo, fumo, bebo…). As melhores listas são de 2006 e parafraseadas.
3. **Formatação de recados:** lista exata de tags, cores e smileys.
4. **Comunidade:** layout completo, fórum, tópico, enquetes, paginação, lista das 28 categorias.
5. **Mensagens:** pastas e limite de caracteres.
6. **Login em pt-BR** (as três linhas "Connect / Discover / Share").
7. **Home de 2008:** se manteve "Sorte de hoje" e os contadores. A caixa de atualizações de jan/2008 e a home de out/2007 têm captura (ver detalhes/02-social.md §5.1).
8. **Limites:** 1.000 amigos (só terceiros), 1.000 comunidades (nenhuma fonte), escala do karma, regra do crush mútuo.
9. **Tela de permissão dos apps** e ranking dos apps de 2008.
10. **Mapa sprite ↔ classe CSS** (`sprite001.gif` × `base037.css`).

Caminhos ainda não tentados: bundles `.js` de 2007–2008 no Wayback (podem ter as strings pt-BR), Ajuda pt-BR em google.com/support/orkut, galeria "orkut2.0" do IDG Now (2008), livro "Orkut para leigos".

## Fontes

As URLs completas (blog oficial mês a mês, ~120 artigos da Central de Ajuda, termos, CSS, imagens no Wayback, imprensa e trabalhos acadêmicos) estão nas seções "Fontes" de cada arquivo em [`detalhes/`](detalhes/):

- [`01-conta-perfil.md`](detalhes/01-conta-perfil.md): conta, login, home, perfil, karma, visitantes, configurações, temas.
- [`02-social.md`](detalhes/02-social.md): amigos, recados, depoimentos, mensagens, atualizações, notificações, chat.
- [`03-comunidades-midia.md`](detalhes/03-comunidades-midia.md): comunidades, fotos, vídeos, busca, moderação.
- [`04-apps-visual-timeline.md`](detalhes/04-apps-visual-timeline.md): apps e jogos, linha do tempo, visual e CSS.
- [`05-rotulos-ptbr.md`](detalhes/05-rotulos-ptbr.md): textos da interface em português.
- [`06-referencias-visuais.md`](detalhes/06-referencias-visuais.md): capturas de tela e imagens do layout.
- [`07-limites-numeros.md`](detalhes/07-limites-numeros.md): números e limites de 2008 (recados, fórum, enquetes, fotos, home).
- [`12-auditoria-2008.md`](detalhes/12-auditoria-2008.md): os 36 recursos que faltavam no Orkult, com a fonte de cada um.
- [`08-servicos-externos.md`](detalhes/08-servicos-externos.md): regras atuais de Google Notícias, YouTube, Nominatim, tiles do OSM e SaferNet.

Principais:

- Blog oficial: https://web.archive.org/web/2009/http://en.blog.orkut.com/ e https://web.archive.org/web/2014/http://blog.orkut.com/
- Central de Ajuda: https://web.archive.org/cdx/search/cdx?url=help.orkut.com/support/*&from=2007&to=2008
- CSS castro: https://web.archive.org/web/20081028192445/http://img3.orkut.com/css/gen/base037.css e https://web.archive.org/web/20081028192435/http://img3.orkut.com/css/gen/castroskin018.css
- Login 2008: https://web.archive.org/web/20081108075254/https://www.google.com/accounts/ServiceLogin?service=orkut
