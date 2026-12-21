# Orkut 2007–2008: aplicativos, linha do tempo e visual

Recorte: aplicativos e jogos (OpenSocial), linha do tempo de produto e layout de 2004 a 2009, visual de 2007–2008 e dados gerais da época.

Legenda:

- **[oficial]**: post do blog oficial do orkut (en.blog.orkut.com), HTML ou CSS servido pelo próprio orkut.com/google.com e capturado pelo Wayback Machine.
- **[reportado]**: imprensa da época ou fonte secundária.
- **[inferência]**: dedução minha a partir das fontes. Não é fato confirmado.
- **NÃO CONFIRMADO**: não achei fonte que sustente.

Método. Li os HTML/CSS brutos do Wayback com o sufixo `id_` (bytes originais, sem a barra do Wayback). Os posts do blog oficial de jun/2007 a jan/2009 foram baixados do Wayback (blog en.blog.orkut.com.br / en.blog.orkut.com). As cópias brutas (posts, login, CSS, Folha/INFO) ficaram no rascunho da pesquisa e não foram preservadas; as URLs do Wayback estão nas Fontes. A data de cada post é a que aparece no próprio post.

---

## 1. Resumo para o clone

| Período                                                    | Layout no ar                                                                                                                                                                                  | Login                                                                                                                                                               |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| jan/2004 → ~23/ago/2007                                    | Layout **"cyclops"** original: tabelas, painéis azul-lavanda `#C9D6EB` sobre fundo `#D4DDED`, cabeçalhos em minúsculas, logo roxo/magenta                                                     | `orkut.com/GLogin.aspx`: texto institucional + iframe de login Google à direita                                                                                     |
| ~23/ago/2007 → out/2009 (para quem não migrou, até depois) | Redesign **"castro"** (nome interno nos arquivos CSS/imagens `img/castro/`): cantos arredondados, cabeçalho azul `#5888C6`, fundo `#D9E6F7`, 3 colunas (143px / centro / 284px), ícones novos | A partir de ~out/2007, `orkut.com` redireciona para `google.com/accounts/ServiceLogin?service=orkut`, página com marca orkut e o texto "Connect / Discover / Share" |
| jun/2008 →                                                 | Mesmo "castro" + **temas** opcionais (12 temas, primeiro só na Índia; tema olímpico no Brasil em ago/2008) + apps OpenSocial no perfil e na barra esquerda                                    | idem                                                                                                                                                                |
| 27–28/out/2009 →                                           | **"Novo orkut"** (2ª reformulação, GWT/AJAX), por convite no início                                                                                                                           | fora do escopo                                                                                                                                                      |

**Conclusão para "2007–2008":** quase todo 2007 até o fim de agosto usou o layout antigo ("cyclops"). Do fim de agosto de 2007 até o fim de 2008 o layout foi o "castro". Ao longo de 2008 o "castro" ganhou apps (mar–jul/2008), temas (jun/2008 na Índia; Brasil parcial), perfil com arrastar e soltar (23/jun/2008), status (25/jun/2008) e chat integrado (20/nov/2008). Para um clone fiel de "2008", o alvo é o "castro".

---

## 2. Aplicativos (OpenSocial)

### 2.1 Datas

| Data               | Evento                                                                                                                                                                                                                                                                                                        | Marca       | Fonte                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------- |
| 01/nov/2007        | Post "orkut opens to developers": terceiros poderão criar apps dentro do orkut. O orkut seria "o primeiro site a usar" o OpenSocial. Desenvolvedores testariam num **sandbox** nas semanas seguintes, e os usuários só teriam apps "later on".                                                                | [oficial]   | en.blog.orkut.com, 01/11/2007 (Amar Gandhi)                                                                         |
| ~01–02/nov/2007    | Sandbox do orkut aberto a desenvolvedores, que se cadastravam e testavam no "container" orkut.                                                                                                                                                                                                                | [reportado] | Techmeme 02/11/2007; Google Enterprise Blog nov/2007                                                                |
| 07/jan/2008        | Retrospectiva oficial: em novembro o orkut se abriu a desenvolvedores, com lançamento da plataforma para usuários "next year".                                                                                                                                                                                | [oficial]   | post "orkut Highlights for 2007"                                                                                    |
| ~fev/2008          | Sandbox com OpenSocial v0.7, apresentado como o mesmo ambiente que iria ao ar para "50M+ users".                                                                                                                                                                                                              | [reportado] | listagem de evento (upcoming.org) citada em busca; não li a página. Data e versão: NÃO CONFIRMADO na fonte primária |
| 21/fev/2008        | "Apps on orkut coming soon": apps para um **subconjunto** de usuários "em algumas semanas" e para todos "várias semanas depois". Sandbox em `sandbox.orkut.com`. Entrada no diretório por **aprovação manual** ("accepting applications into the directory manually"). Docs em `code.google.com/apis/orkut/`. | [oficial]   | post de 21/02/2008                                                                                                  |
| 06/mar–28/mar/2008 | Série "App highlight" com posts de desenvolvedores, antes do lançamento: PhotoAttack (06/03), Hangout (10/03), Crazy Story Game (13/03), go4it (26/03), iRead (28/03).                                                                                                                                        | [oficial]   | posts de mar/2008                                                                                                   |
| 28/mar/2008        | Technology Review: até então os apps OpenSocial só tinham sido lançados no Orkut e no MySpace.                                                                                                                                                                                                                | [reportado] | technologyreview.com                                                                                                |
| 16/abr/2008        | "Apps are live in India": começa a liberação dos apps para **todos na Índia**, com expansão "a todos os orkuteiros, em idiomas locais, nas próximas semanas". Até **25 apps** por perfil. Os amigos veem os apps e podem interagir com eles. Link **"add apps"** no perfil.                                   | [oficial]   | post de 16/04/2008 (Manu Rekhi)                                                                                     |
| 10–14/jul/2008     | **Brasil**: OpenSocial no orkut a partir de 10/07, liberação gradual e todos com acesso até 14/07. Cerca de **20 apps em português**.                                                                                                                                                                         | [reportado] | Baguete, 08/07/2008                                                                                                 |
| 23/jun/2008        | Até aqui só 3 apps podiam aparecer no perfil. Passa a ser opcional por app (caixa "Add to my profile" acima do botão "Add Application"), com reordenação por arrastar e soltar. Texto: "users in many parts of the world can also add OpenSocial applications".                                               | [oficial]   | post "Drag and drop to customize your profile page"                                                                 |
| 28/out/2008        | "Mais de 600 apps". O diretório mostra os mais populares, os mais novos e 3 apps adicionados por amigos. Botão "add apps".                                                                                                                                                                                    | [oficial]   | post de 28/10/2008                                                                                                  |
| 24/jan/2009        | "thousands of fun apps on orkut". Cartão de 5º aniversário via app "Greeting Card".                                                                                                                                                                                                                           | [oficial]   | post "orkut is turning five!"                                                                                       |

**Respostas diretas:**

- "Sandbox em nov/2007?" **Sim** [oficial, 01/11/2007].
- "Lançamento para usuários em 2008?" **Sim**, em etapas. Subconjunto a partir de ~mar/2008, que é inferência: o post de 21/02 fala em "a couple weeks", e os posts "since apps recently went live" começam em 01/05/2008. Índia em 16/04/2008 [oficial]. Brasil em 10–14/07/2008 [reportado]. Não achei a data exata do primeiro subconjunto: NÃO CONFIRMADO.

### 2.2 Como funcionavam (2008)

- **Onde aparecem:** "access them from the lefthand navigation bar after you add them". As páginas de app teriam o "look and feel" de páginas do orkut [oficial, 01/11/2007]. No perfil, os apps aparecem como blocos ("applications or showcases") reordenáveis por arrastar e soltar. Antes de 23/06/2008 o limite era 3 no perfil [oficial].
- **Instalação:** link/botão "add apps" no perfil leva ao diretório, depois à página do app, com a caixa "Add to my profile" e o botão "Add Application" [oficial, 16/04 e 23/06/2008]. Limite de 25 apps por usuário [oficial, 16/04/2008]. Ferramenta (ícone "tool") no canto superior direito de cada app no perfil [oficial, 23/06/2008].
- **Permissões:** "You will have to opt-in to any application to use it and give it permission to access your profile". Dá para remover a qualquer momento. Quem não instalou ainda pode interagir com o app no perfil de um amigo. Há botão para denunciar app [oficial, 01/11/2007]. O texto exato da tela de permissão de 2008: NÃO CONFIRMADO.
- **Visões OpenSocial:** "profile" (pequena, no perfil) e "canvas" (página cheia) [reportado: docs/livros OpenSocial]. Uma referência comunitária de 2009 cita canvas de 760px de largura no orkut: NÃO CONFIRMADO em fonte oficial.
- **Diretório (out/2008):** mais populares, mais novos e "apps de amigos" [oficial, 28/10/2008]. O CSS de out/2008 tem as classes `.moreappgrid`, `.appdragging`, `.appzippy`, `.appmsgborder` e `.appmsgtitle` (caixa de mensagem de app com cabeçalho `appmsgheader.png` e logo orkut) [oficial: CSS base037/castroskin018].
- **Docs:** a página inicial do desenvolvedor (cópia de jan/2009) cita sandbox, envio ao diretório, "Anatomy of an orkut Application" e Developer's Guide [oficial, arquivo UNT]. Não consegui abrir o Developer's Guide (404).

### 2.3 Apps e jogos confirmados até o fim de 2008

| App                                                                   | Evidência de que existia no orkut até 2008                                                                   | Marca                              |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| PhotoAttack                                                           | post 06/03/2008                                                                                              | [oficial]                          |
| Hangout (Auciti)                                                      | post 10/03/2008: agendar encontros com amigos                                                                | [oficial]                          |
| Crazy Story Game                                                      | post 13/03/2008                                                                                              | [oficial]                          |
| go4it                                                                 | post 26/03/2008                                                                                              | [oficial]                          |
| iRead                                                                 | post 28/03/2008                                                                                              | [oficial]                          |
| Viibee                                                                | post 01/04/2008                                                                                              | [oficial]                          |
| TypeRacer                                                             | post 04/04/2008                                                                                              | [oficial]                          |
| ReadingSocial                                                         | post 15/04/2008                                                                                              | [oficial]                          |
| myHangman                                                             | post 18/04/2008                                                                                              | [oficial]                          |
| iPoke e Teen Patti (Minglebox, foco Índia)                            | post 01/05/2008                                                                                              | [oficial]                          |
| iLike (música; enviar trecho de música como scrap; "iLike Challenge") | post 05/05/2008                                                                                              | [oficial]                          |
| BuboMe (balões e temas em fotos; disponível em português)             | post 26/05/2008                                                                                              | [oficial]                          |
| Joga TV                                                               | post 11/07/2008                                                                                              | [oficial] (título; não li o corpo) |
| **BuddyPoke**                                                         | post oficial de 20/11/2008 cita amigos "bumping hips on BuddyPoke"                                           | [oficial]                          |
| iFan (celebridades)                                                   | post 02/12/2008                                                                                              | [oficial]                          |
| Greeting Card                                                         | post 24/01/2009, já no limite do recorte                                                                     | [oficial]                          |
| Ask Friends                                                           | 05/11/2007: recurso **do próprio orkut**, não OpenSocial, ativado em "add stuff" e exibido na barra esquerda | [oficial]                          |

- **BuddyPoke no Brasil:** em jun/2009, 34 milhões de usuários no orkut, 98% brasileiros [reportado, Baguete 01/06/2009]. A Mentez publicava no Brasil desde nov/2008 [reportado]. Que ele fosse "o mais popular em 2008": NÃO CONFIRMADO. Há indício oficial forte de popularidade em nov/2008.
- **RockYou / Slide:** NÃO CONFIRMADO no orkut até 2008. Só achei a RockYou dizendo em mar/2008 que gastava "90%" dos recursos em OpenSocial (Fortune), sem citar apps no orkut.
- **Ranking oficial dos apps mais populares em 2008:** NÃO CONFIRMADO, não encontrado.

### 2.4 Detalhes de uso (pesquisa de dez/2026)

Lidos no Arquivo.pt. "DG out/2008" é o Developer's Guide capturado em 26/10/2008 (`http://code.google.com/apis/orkut/docs/orkutdevguide.html`, ts 20081026073103). "DG 0.8" é a versão 0.8 capturada em 26/05/2009 e pode descrever um estado posterior.

- **Página do app antes de adicionar** [oficial, DG out/2008]: mostra avaliações e comentários de outros usuários e o botão "add application". O DG 0.8 acrescenta nome, descrição, screenshot e os privilégios. A mesma página serve de página de instalação.
- **Rótulos pt-BR** [reportado, tapanacara.com.br, jul/2008]: "+ adicionar apps" leva ao diretório. Na página do app, à direita, há duas caixas já marcadas, **"Adicionar ao meu perfil"** e **"Postar atualizações para os meus amigos"**, e o botão **"adicionar aplicativo"**. Depois de adicionar, abre o canvas (DG 0.8).
- **Consentimento** [oficial, DG out/2008, inglês]: (1) o app acessa as informações do perfil e a lista de amigos; (2) ganha um link na barra esquerda; (3) pode pôr um gadget no perfil; (4) OPCIONAL, pode postar nas atualizações. O texto pt-BR: NÃO CONFIRMADO.
- **Dados repassados** [oficial]: nada de telefone, e-mail, aniversário ou endereço (DG out/2008). Quando um amigo adiciona um app, nome, endereço do perfil e foto vão ao desenvolvedor (política de privacidade de 21/05/2008).
- **Avaliações** [oficial]: havia notas e comentários na página do app. Escala e formulário: NÃO CONFIRMADO. O diretório mostra 5 estrelas (captura 041).
- **Gerenciar** [oficial, DG out/2008]: página "My applications" (MyApps.aspx) para remover e reordenar com setas. Só os 3 primeiros aparecem no perfil. No DG 0.8, os 3 primeiros ficam abertos e os outros recolhidos; o box tem uma **chave inglesa** (página de info e configurações) e um menu para esconder do perfil ou remover, mais "denunciar". A página de info permite esconder do perfil e impedir as atualizações.
- **Atividades** [oficial, DG out/2008]: só quando o dono usa o app; aparecem nas atualizações dos amigos; instalar ou remover não gera atualização na home. Limite: **3 por app, por pessoa, por dia**. As diretrizes proíbem "fulano está usando o app" e postagem automática ao instalar (05/08/2008).
- **Mensagens de app** [oficial, 14/05 e 26/06/2008]: `requestSendMessage` abre um diálogo com título, corpo, destinatário e um botão "send"; limite de 10 por pessoa por dia, somando todos os apps. `requestShareApp` em 2008: NÃO CONFIRMADO.
- **Tamanhos**: box de perfil com 280 px de altura, expansível até 500 [diretrizes de abr/2008, cópia de terceiros]. Largura do canvas: NÃO CONFIRMADO.
- **Limites** [oficial]: 25 apps por pessoa (10/07/2008, pt); AppData de **10 KB por pessoa por app** (mar/2008).
- **Ao remover**: o app não podia guardar dados vindos do orkut por mais de 7 dias [diretrizes]. Se o orkut apagava o AppData: NÃO CONFIRMADO.

### 2.5 Fora do escopo (2009+)

| Jogo                                                 | O que achei                                                                                                                             | Marca                                                                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Colheita Feliz (Elex, publicado pela Mentez)         | Cobertura mais antiga achada: TecMundo, dez/2009, já como sucesso. A Mentez lançou jogos irmãos em abr/2010. Sem data exata de estreia. | [reportado]. Estreia em 2008: NÃO CONFIRMADO, sem nenhum indício. **Tratar como fora do escopo (2009).** |
| Mini Fazenda, Café Mania, MegaCity, GolMania (Vostu) | A Vostu foi fundada em mai/2007. Promoções em Café Mania e Mini Fazenda datadas de 2011. MegaCity ~mai/2011, GolMania set/2011.         | [reportado]. Datas de estreia NÃO CONFIRMADAS, mas nada indica 2008. **Fora do escopo.**                 |
| Vila Mágica, Ilha dos Sonhos (Mentez)                | 2010                                                                                                                                    | [reportado]. **Fora do escopo.**                                                                         |
| Joga Craque (Vostu)                                  | Sem data                                                                                                                                | NÃO CONFIRMADO                                                                                           |

---

## 3. Linha do tempo 2004 → 2009 (produto e layout)

| Data                     | Mudança                                                                                                                                                                                                                                                                  | Marca / fonte                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| 22 ou 24/jan/2004        | Lançamento. A Wikipedia dá 22 no texto e 24 no infobox. O blog oficial comemora aniversário em 24/jan ("orkut at 4!" 24/01/2008; "turning five" 24/01/2009).                                                                                                             | [oficial] para 24/jan como aniversário                                                                        |
| 2004–ago/2007            | "simple blue site with a friendly purple logo"                                                                                                                                                                                                                           | [oficial] post 23/08/2007                                                                                     |
| primavera de 2006        | Inglês (UK) introduzido como idioma                                                                                                                                                                                                                                      | [oficial] post 25/03/2008                                                                                     |
| jan/2007                 | Primeira função móvel: scraps por SMS com a Claro (Brasil). Depois Amazônia Celular, Brasil Telecom, Telemig Celular.                                                                                                                                                    | [oficial] retrospectiva 07/01/2008                                                                            |
| fev/2007                 | Vídeos favoritos (YouTube/Google Video) no perfil                                                                                                                                                                                                                        | [oficial] idem                                                                                                |
| abr/2007                 | Enquetes em comunidades                                                                                                                                                                                                                                                  | [oficial] idem                                                                                                |
| mai/2007                 | Feeds (blogs, Picasa) via "add stuff" na barra esquerda                                                                                                                                                                                                                  | [oficial] idem                                                                                                |
| jun/2007                 | Blog oficial lançado, em inglês e português (blog.orkut.com)                                                                                                                                                                                                             | [oficial] idem                                                                                                |
| 10/ago/2007              | Scraps "rich content": foto, HTML e embed (YouTube, slide.com)                                                                                                                                                                                                           | [oficial] post 10/08/2007                                                                                     |
| 23/ago/2007              | "Coming Soon: A New Look!": anúncio do redesign com liberação gradual para usuários aleatórios                                                                                                                                                                           | [oficial]                                                                                                     |
| 24/ago/2007              | "True Blue Simplicity": "staying true to blue", cantos arredondados, ícones novos                                                                                                                                                                                        | [oficial]                                                                                                     |
| 28/ago/2007              | Liberação a uma fração dos usuários desde "last week". Cabeçalho reorganizado: os mais importantes são **homepage, scrapbook, friends e communities**, nos lugares de destaque do cabeçalho. Rodapé ganha links para a central de ajuda e "what's new" (o blog).         | [oficial]                                                                                                     |
| 29/ago/2007              | Caixa de amigos com **9** amigos em vez de 8, na home e no perfil. Na barra esquerda, links do conteúdo do amigo sob a foto dele (recados/testimonials, perfil, scrapbook, álbum, feeds) e "more" (mensagem, teaser, favoritos, crushlist, hotlist, ignorar, denunciar). | [oficial]                                                                                                     |
| 31/ago/2007              | Idiomas hindi, bengali, marati, tâmil e télugo, num total de 17 (12 + 5). O post fala em "5 new languages". A Wikipedia lista 6, incluindo canarês: NÃO CONFIRMADO.                                                                                                      | [oficial]                                                                                                     |
| 05/set/2007              | Caixa **"Updates from your friends"** na home, com opção de esconder nas configurações                                                                                                                                                                                   | [oficial]                                                                                                     |
| 01/out/2007              | Login: "where did the faces go?". Os rostos da página de login foram aposentados por desempenho.                                                                                                                                                                         | [oficial]                                                                                                     |
| out/2007                 | Álbum passa de 12 para **100 fotos**                                                                                                                                                                                                                                     | [oficial]                                                                                                     |
| 20/out/2007 (1ª captura) | `GLogin.aspx` passa a redirecionar para `google.com/accounts/ServiceLogin?service=orkut`, que vira a página de login                                                                                                                                                     | [oficial: cabeçalhos HTTP do Wayback]                                                                         |
| 01/nov/2007              | Abertura a desenvolvedores (OpenSocial, sandbox)                                                                                                                                                                                                                         | [oficial]                                                                                                     |
| 08 ou 10/nov/2007        | Tema de Diwali para a Índia (post "Lighting the way for Diwali", 10/11/2007). A Wikipedia diz 08/11.                                                                                                                                                                     | [oficial] para o post                                                                                         |
| 14/nov/2007              | 10 visitantes recentes do perfil                                                                                                                                                                                                                                         | [oficial] título                                                                                              |
| dez/2007                 | Privacidade de fotos, vídeos, depoimentos e scraps                                                                                                                                                                                                                       | [oficial]                                                                                                     |
| 21/fev/2008              | Apps em breve                                                                                                                                                                                                                                                            | [oficial]                                                                                                     |
| 27/mar/2008              | Grupos de amigos filtram os updates na home                                                                                                                                                                                                                              | [oficial]                                                                                                     |
| 01/abr/2008              | Nome do site trocado por "yogurt" (1º de abril)                                                                                                                                                                                                                          | [reportado] Wikipedia; NÃO CONFIRMADO em fonte primária                                                       |
| 16/abr/2008              | Apps na Índia; orkut no celular (17/04)                                                                                                                                                                                                                                  | [oficial]                                                                                                     |
| ~mai/2008                | Versão de baixa banda                                                                                                                                                                                                                                                    | [oficial] post 04/06/2008                                                                                     |
| 02/jun/2008              | **Temas**: 12 temas para parte dos usuários indianos. Link **"change theme"** na barra superior, aba "themes" no editar perfil, "get this theme" no perfil de amigos, opção de desativar todos.                                                                          | [oficial]                                                                                                     |
| 05/jun/2008              | Comunidades privadas                                                                                                                                                                                                                                                     | [oficial] título                                                                                              |
| 10/jun/2008              | Marcação de pessoas em fotos ("Tag- that's me!")                                                                                                                                                                                                                         | [oficial] título                                                                                              |
| 23/jun/2008              | Perfil com arrastar e soltar; apps opcionais no perfil                                                                                                                                                                                                                   | [oficial]                                                                                                     |
| 25/jun/2008              | **Status** ("o que você está fazendo") aparece nas homes dos amigos                                                                                                                                                                                                      | [oficial]                                                                                                     |
| 10/jul/2008              | Teclas de acesso (alt+shift+): h home, p perfil, s scrapbook, b amigos, c comunidades, l logout                                                                                                                                                                          | [oficial]                                                                                                     |
| 10–14/jul/2008           | Apps no Brasil                                                                                                                                                                                                                                                           | [reportado] Baguete                                                                                           |
| jul→set/2008             | Gestão mundial do orkut passa ao Google Brasil (BH)                                                                                                                                                                                                                      | [reportado] Folha/INFO, ver §5                                                                                |
| 12/ago/2008              | Tema olímpico (Pequim) para perfis do Brasil, por um ícone verde-amarelo no topo                                                                                                                                                                                         | [reportado] MacMagazine                                                                                       |
| 25/set/2008              | E-mails do orkut redesenhados; recurso de eventos ("social events") novo                                                                                                                                                                                                 | [oficial]                                                                                                     |
| 09/out/2008              | orkut para iPhone                                                                                                                                                                                                                                                        | [oficial] título                                                                                              |
| 24/out/2008              | Tema "Fireworks!" de Diwali na Índia, pelo botão "change theme" ao lado do e-mail no topo                                                                                                                                                                                | [oficial] post 30/10/2008                                                                                     |
| 28/out/2008              | Diretório de apps com "apps dos amigos"; mais de 600 apps                                                                                                                                                                                                                | [oficial]                                                                                                     |
| 20/nov/2008              | **Google Talk integrado** no orkut, com liberação gradual                                                                                                                                                                                                                | [oficial]                                                                                                     |
| 24/jan/2009              | 5 anos: doodle comemorativo; IM, eventos, privacidade de fotos, mobile e apps                                                                                                                                                                                            | [oficial]                                                                                                     |
| fev/2010                 | Post sobre temas: "Brazil and India only"                                                                                                                                                                                                                                | [reportado] Wikipedia, citando en.blog.orkut.com 02/2010. Fora do escopo                                      |
| 27–28/out/2009           | **"Novo orkut"** (2ª reformulação) para um grupo limitado, por convite; GWT/AJAX; dava para voltar ao antigo                                                                                                                                                             | [reportado] Wikipedia → en.blog.orkut.com.br/2009/10/introducing-new-version-of-orkut-fun.html; não li o post |

**Observações:**

- Não houve "nova home em 2008" como evento isolado. A home do "castro" ganhou blocos ao longo de 2007–2008: updates (set/2007), filtro por grupos (mar/2008), status (jun/2008), chat (nov/2008) [inferência a partir dos posts].
- Os "temas em 2008" eram parciais: Índia em jun/2008 [oficial]; Brasil com pelo menos o tema olímpico em ago/2008 [reportado]. A disponibilidade de um catálogo completo de temas para o Brasil em 2008: NÃO CONFIRMADO.

---

## 4. Visual 2007–2008

### 4.1 Layout antigo "cyclops" (até ~ago/2007). Fonte: CSS `img1.orkut.com/cyclops007.css` (cópia de 23/06/2007) [oficial]

- **Tipografia:** `Verdana, Arial, sans-serif`. Corpo a 84%, tabelas a 12px. Títulos `.title` 16px negrito. `.profileTitle` 20px negrito. `.capitalizedTitle` em `Tahoma, Verdana, Arial` 24px. Cabeçalhos de painel e abas em **minúsculas** (`text-transform: lowercase`), igual aos botões `.btn`.
- **Cores:**
  - fundo `#D4DDED`;
  - painel `#C9D6EB` com borda `#A1BBE4`;
  - cabeçalho de painel `#E5ECF4`;
  - linhas alternadas `#BFD0EA` / `#C9D6EB`;
  - barra de menu do topo `#BFD0EA`, links pretos, hover branco;
  - rodapé: barra `#A1BBE4` com links brancos; texto `#2242C0`, borda `#6E96D5`;
  - links `#0047BE`, hover **magenta `#C40098`**;
  - `.orkutTitle` `#C40098`;
  - menu lateral `li.navList` `#E5ECF4`, hover `#6E96D5` com texto branco;
  - aviso amarelo `#FCF0D8` com borda `#D3BE96`.
- **Cores das seções do perfil:**
  - social: `#E4F2F9` / branco;
  - profissional: `#EBFFED` / branco;
  - pessoal: `#FCF0D8` / branco;
  - comunidade: `#F0E8F5` / branco.
- **Página de login 2007**: `orkut.com/GLogin.aspx`, captura de 08/08/2007 [oficial]:
  - Título `orkut - Login`.
  - Faixa superior com o menu "Home | Join orkut | Help" e imagens `tr8.gif`/`tr4.gif`.
  - Painel branco à esquerda com o logo `i_o.gif` (58×20) seguido do texto: "is an online community that connects people through a network of trusted friends. We are committed to providing an online meeting place for people to socialize, make new acquaintances and find others who share their interests. Join **orkut** now to create and connect with your own social circle." A citação é texto de interface, curto e funcional.
  - Imagem `img2.orkut.com/img/logo.jpg` com alt/título **"who do you know?"**.
  - Link "Learn more about keeping orkut beautiful".
  - À direita, coluna de 264px com o painel "login" contendo um iframe `google.com/accounts/ServiceLoginBox?service=orkut` e o quadro "Not a member yet? JOIN NOW".
  - Rodapé "in affiliation with Google" e links "About orkut | Safety center | Privacy | Terms".
  - Se `logo.jpg` era o mosaico de "rostos" citado em out/2007: [inferência], NÃO CONFIRMADO.

### 4.2 Layout "castro" (ago/2007 → 2009). Fontes: `sprited_base009.css` (15/03/2008), `base037.css` e `castroskin018.css` (28/10/2008) [oficial]

- **Tipografia:** `Verdana, Arial, sans-serif` 12px em tudo. Títulos de módulo `h1` em `Tahoma` 24px normal. `h2` em Tahoma 15px. Datas `.dte` 10px `#979797` em minúsculas. Botões `.grabtn` 10px negrito minúsculo, com imagens `btnbox_l/r.gif`.
- **Grade:** `#container` com min 920px e max 1003px, centralizado.
  - `#lbox` (coluna esquerda) com **143px**: foto e menu do usuário.
  - `#mbox` (centro) com margens de 151px à esquerda e 292px à direita.
  - `#rbox` (coluna direita) com **284px**: amigos e comunidades.
  - Variantes `#mboxfull` (sem a coluna direita).
  - Módulos `.module` com cantos arredondados em PNG: `box_top_lh/rh.png`, `box_bot_lh/rh.png`, `box_mid_rh.png`.
- **Cabeçalho:** `#header` com 32px, fundo `header_bg.png` e cor `#5888C6`. Logo `castro/orkut_logo.png` num bloco de 80px com fundo `#F2F4F9`. Links brancos 11px. Busca `.mainsearch` de 165px à direita, com fundo `search_bg.png`. À direita fica a área `ul.login`, com o e-mail do usuário em branco (`.useremail`). O botão "change theme" ficava "ao lado do seu e-mail no topo" [oficial, 30/10/2008]. Itens do menu: home, scrapbook, friends, communities [oficial, 28/08/2007]. O rótulo exato e a ordem em pt-BR ("Início | Recados | Amigos | Comunidades"?): **NÃO CONFIRMADO**, nenhuma página logada arquivada.
- **Cores (castroskin018):**
  - fundo `#D9E6F7`;
  - cabeçalho `#5888C6`;
  - módulos brancos;
  - listas alternadas `#DDEEFF` (`#def`) / `#EFF7FF`;
  - item selecionado com borda `#5888C6`;
  - links `#02679C`, hover `#00344F` sublinhado;
  - texto alternativo/destaque `#C61E99` (`.alttxt`);
  - obrigatório `#C40098`;
  - dia de hoje no calendário `#AE0A84`;
  - abas internas `ul.intabs` em imagens `tabsel/tabnotsel`, aba selecionada com texto branco;
  - divisória de abas `#86A1C4`;
  - botões de usuário `a.userbutton` com texto `#314973`.
- **Rodapé:** `footer_l.png`/`footer_r.png`, mini-logo orkut `orkut_logo_sml.png` (43×16) à esquerda, logo Google `google_logo_sml.png` (56×19) à direita com texto 10px `#666`.
- **Ícone:** `favicon.ico` em img1.orkut.com.
- **Login 2008:** `google.com/accounts/ServiceLogin?service=orkut`, capturas de 14/03/2008 e 08/11/2008 com o mesmo HTML [oficial]:
  - Título `orkut - login`, fundo `#D4DDED`, Verdana 12px.
  - Painel branco à esquerda com o logo `img1.orkut.com/img/doodle/orkut_logo.gif` (alt "Who do you know?") e três linhas centralizadas com a palavra-chave em magenta `#B11E89` negrito:
    - "**Connect** with friends and family using scraps and instant messaging"
    - "**Discover** new people through friends of friends and communities"
    - "**Share** your videos, pictures, and passions all in one place"
  - À direita, caixa de 264px com fundo `#E8EEFA`: "Sign in to orkut with your Google Account", campos Email/Password em Arial, "Remember me on this computer.", botão "Sign in", "I cannot access my account", "Not a member yet? JOIN NOW".
  - Rodapé `#BCCDE9`: "©2008 Google - About Orkut - Safety Center - Privacy - Terms". Os links seguem o padrão `#0047BE` com hover `#C40098`.
- **Versão pt-BR do login** (texto em português): NÃO CONFIRMADO, as capturas estão em `hl=en-US`.
- **Página "Main" (sem JS):** em jul/2008 carregava `base022.css` e `castroskin013.css` e mostrava "JavaScript must be enabled…" com link para `m.orkut.com` [oficial].

### 4.3 Logo, mascotes e ilustrações

- Logo descrito oficialmente como "friendly purple logo" [oficial, 23/08/2007]. A cor exata do arquivo de logo não foi medida: NÃO CONFIRMADO. Os textos de marca no CSS usam magenta `#C40098`/`#B11E89`/`#C61E99` [oficial].
- Slogan "who do you know?" no alt das imagens de logo em 2007 e 2008 [oficial].
- Mascotes: NÃO CONFIRMADO, nenhuma fonte achada. "Keeping orkut beautiful" e "Stay Beautiful" eram bordões oficiais [oficial]. O erro "no donut for you" aparece no post de 01/10/2007 [oficial].
- Doodles: pasta `img/doodle/` usada no login (2008) e doodle de 5º aniversário (24/01/2009) [oficial].

---

## 5. Dados gerais da época

- **Usuários por país:**
  - mar/2004: EUA 51%, Japão 7,7%, Brasil 5,2% [reportado: Wikipedia, sem citação].
  - Em 2008, segundo a Folha (07/08/2008): "O país é o que tem mais pessoas cadastradas no portal (54%), seguida pela Índia (17%) e Estados Unidos (15%)". Ibope/NetRatings: 16,1 milhões de usuários únicos em residências no Brasil em maio/2008 [reportado].
- **Comunidades:** mais de 45 milhões, das quais 40,46 milhões em português, mais de 10 vezes o inglês (3,74 mi). Maior comunidade "Eu amo a minha MÃE!" com 3,9 mi de membros [oficial, 25/03/2008].
- **Google Brasil (2008):** anúncio de 07/08/2008. O controle passa da Califórnia para o escritório de **Belo Horizonte**, com transição iniciada em julho e prevista para dois meses. Engenharia dividida com a Índia. Servidores seguem na Califórnia, com conteúdo de brasileiros replicado em servidores no Brasil (acordo com o Ministério Público) [reportado: Folha Online 07/08/2008; INFO Online 07/08/2008; G1].
- **Idiomas:** 12 idiomas antes de ago/2007 [oficial, 23/08/2007]. Com 5 indianos novos chegou a 17 em 31/08/2007 [oficial]. A lista completa dos 12 originais: NÃO CONFIRMADO. Português, inglês, inglês UK, espanhol e francês aparecem nas estatísticas de comunidades; estoniano também aparece como idioma de comunidade, mas isso não prova que fosse idioma da interface.
- **Navegadores/plataforma:** dica oficial de 2007 sobre o Windows XP SP2 para fontes indianas no IE [oficial].

---

## 6. Snapshots de referência visual (Wayback)

Para ver com a barra do Wayback, use as URLs como estão. Para ver o HTML original sem a barra, troque o timestamp `AAAAMMDDhhmmss` por `AAAAMMDDhhmmssid_`.

1. Login 2007, pré-redesign:
   https://web.archive.org/web/20070808064528/http://www.orkut.com:80/GLogin.aspx
   (também 20070701031525 e 20070601062601)
2. Raiz em 2007, redireciona para GLogin:
   https://web.archive.org/web/20070701153544/http://www.orkut.com/
3. Login 2008, Google Accounts com marca orkut, mar/2008:
   https://web.archive.org/web/20080314222759/https://www.google.com/accounts/ServiceLogin?service=orkut&continue=http%3A%2F%2Fwww.orkut.com%2FRedirLogin.aspx%3Fmsg%3D0%26page%3Dhttp%253A%252F%252Fwww.orkut.com%252FHome.aspx&hl=en-US&rm=false&passive=true
4. Login 2008, nov/2008:
   https://web.archive.org/web/20081108075254/https://www.google.com/accounts/ServiceLogin?service=orkut&hl=en-US&rm=false&continue=http%3A%2F%2Fwww.orkut.com%2FRedirLogin.aspx%3Fmsg%3D0%26page%3Dhttp%253A%252F%252Fwww.orkut.com%252FHome.aspx&cd=US&passive=true&skipvpage=true&sendvemail=false
5. Página Main (aviso sem JS, CSS castro), jul/2008:
   https://web.archive.org/web/20080717030350/http://www.orkut.com:80/Main
6. CSS antigo:
   https://web.archive.org/web/20070623163928/http://img1.orkut.com/cyclops007.css
7. CSS castro, mar/2008:
   https://web.archive.org/web/20080315164400/http://img1.orkut.com/sprited_base009.css
8. CSS castro, out/2008:
   https://web.archive.org/web/20081028192445/http://img3.orkut.com/css/gen/base037.css
   e https://web.archive.org/web/20081028192435/http://img3.orkut.com/css/gen/castroskin018.css
9. CSS de enquetes, set/2007:
   https://web.archive.org/web/20070925140502/http://img3.orkut.com/cyclops_polls001.css
10. Blog oficial, posts do redesign (ago/2007):
    https://web.archive.org/web/2007/http://en.blog.orkut.com/2007/08/coming-soon-new-look.html

Atenção: a captura 20080315154447 de `https://www.orkut.com/` é **uma página do Google Search**, artefato do crawl, e não serve. Não há páginas logadas (Home, Profile, Scrapbook) úteis arquivadas: as capturas "200" de 2007 têm cerca de 2KB e são o redirecionamento de login [inferência pelo tamanho; não abri todas].

Imagens citadas nos HTML/CSS para buscar no Wayback depois. Não verifiquei se estão arquivadas.

- `img2.orkut.com/img/logo.jpg` e `img2.orkut.com/img/i_o.gif` (2007)
- `img1.orkut.com/img/doodle/orkut_logo.gif` (login 2008)
- `img3.orkut.com/img/castro/orkut_logo.png`, `orkut_logo_sml.png`, `header_bg.png`, `box_*.png`, `footer_l/r.png`, `sprite001.gif`, `search_bg.png`, `tabsel_*.gif`

---

## 7. Lacunas

1. Data exata em que os apps saíram do sandbox para o primeiro subconjunto de usuários (entre 21/02 e ~01/05/2008).
2. Data em que os apps chegaram a todos fora da Índia e do Brasil, e a data de "todos no mundo".
3. Texto e tela exatos de permissão e instalação de app em 2008; largura das visões profile e canvas.
4. Ranking dos apps mais populares em 2008. BuddyPoke tem indício oficial de popularidade em nov/2008, sem ranking. RockYou e Slide sem evidência no orkut.
5. Datas de estreia de Colheita Feliz, Mini Fazenda e Café Mania. Tudo indica 2009+, mas não há data exata.
6. Rótulos exatos em **português** do cabeçalho, do menu esquerdo e dos botões em 2007 e 2008 (ex.: "Início", "Recados", "Amigos", "Comunidades", "Sair", "configurações", "adicionar aplicativos"). Não há página logada arquivada. Fontes possíveis: capturas de tela da imprensa, central de ajuda pt-BR arquivada, help.orkut.com.
7. Versão pt-BR do texto do login (2007 e 2008).
8. Cor e forma exatas do logo, e se `logo.jpg` era o mosaico de rostos. Precisa baixar as imagens do Wayback.
9. Catálogo de temas no Brasil em 2008 (além do tema olímpico de 12/08/2008).
10. Data exata em que o login migrou de GLogin para a página do Google: entre 08/08/2007 (última captura 200) e 20/10/2007 (primeira 302).
11. Lista completa dos 12 idiomas de interface antes de ago/2007.
12. "yogurt" (01/04/2008) e a lista de 6 idiomas indianos: só na Wikipedia.

---

## 8. Fontes

**Blog oficial do orkut** (cópias do Wayback; base `http://en.blog.orkut.com/`):

| Data               | Título                                                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| 10/08/2007         | Spice up your Scraps!                                                                                          |
| 23/08/2007         | Coming Soon: A New Look! (`/2007/08/coming-soon-new-look.html`)                                                |
| 24/08/2007         | Redesign Preview: True Blue Simplicity                                                                         |
| 28/08/2007         | Redesign Preview: It's the little things...                                                                    |
| 29/08/2007         | Redesign Preview: New Friends                                                                                  |
| 31/08/2007         | orkut in Hindi, Bengali, Marathi, Tamil and Telugu!                                                            |
| 05/09/2007         | What's new with your orkut friends?                                                                            |
| 01/10/2007         | A Proper Goodbye for the login page faces!                                                                     |
| 01/11/2007         | orkut opens to developers                                                                                      |
| 05/11/2007         | Ask Friends                                                                                                    |
| 07/01/2008         | orkut Highlights for 2007                                                                                      |
| 21/02/2008         | Apps on orkut coming soon                                                                                      |
| 06/03 a 28/03/2008 | App highlights: PhotoAttack, Hangout, Crazy Story Game, go4it, iRead                                           |
| 25/03/2008         | The Global Community                                                                                           |
| 27/03/2008         | The latest updates from your friends                                                                           |
| 01/04 a 26/05/2008 | App highlights: Viibee, TypeRacer, ReadingSocial, myHangman, iPoke/Teen Patti, iLike, BuboMe                   |
| 16/04/2008         | Apps are live in India                                                                                         |
| 02/06/2008         | If you're in India and feel like a change of scene... (`/2008/06/if-youre-in-india-and-feel-like-change.html`) |
| 04/06/2008         | A faster, lighter version of orkut                                                                             |
| 23/06/2008         | Drag and drop to customize your profile page                                                                   |
| 25/06/2008         | What are your friends up to?                                                                                   |
| 10/07/2008         | Making orkut more accessible                                                                                   |
| 25/09/2008         | A new look for orkut emails                                                                                    |
| 28/10/2008         | Need to know which apps to add?                                                                                |
| 30/10/2008         | This year's Diwali theme                                                                                       |
| 20/11/2008         | Fully integrated chat in orkut                                                                                 |
| 02/12/2008         | I'm a fan of this app!                                                                                         |
| 24/01/2009         | orkut is turning five!                                                                                         |

Novo orkut, citado via Wikipedia e não lido: https://web.archive.org/web/20120511082848/http://en.blog.orkut.com.br/2009/10/introducing-new-version-of-orkut-fun.html

**HTML e CSS oficiais (Wayback):** as URLs da §6, mais o CDX de orkut.com, GLogin.aspx, Home.aspx e Main (consulta `https://web.archive.org/cdx/search/cdx?url=...`).

**Desenvolvedores:**

- https://webarchive.library.unt.edu/web/20090118172012mp_/http://code.google.com/apis/orkut
- https://cloud.googleblog.com/2007/11/opensocial-for-business.html
- https://www.techmeme.com/071102/p30

**Imprensa:**

- https://www.baguete.com.br/noticias/opensocial-chega-ao-orkut (08/07/2008)
- https://www.baguete.com.br/noticias/mentez-quer-ganhar-dinheiro-com-buddypoke (01/06/2009)
- https://web.archive.org/web/20080911215319/http://www1.folha.uol.com.br/folha/informatica/ult124u430818.shtml (Folha, 07/08/2008)
- https://web.archive.org/web/20110927212315/http://info.abril.com.br/aberto/infonews/082008/07082008-23.shl (INFO, 07/08/2008)
- http://g1.globo.com/Noticias/Tecnologia/0,,MUL715477-6174,00-FILIAL+BRASILEIRA+DO+GOOGLE+VAI+ASSUMIR+CONTROLE+MUNDIAL+DO+ORKUT.html (não lido)
- https://macmagazine.com.br/post/2008/08/12/orkut-brasil-em-tema-olimpico/ (12/08/2008)
- https://www.technologyreview.com/2008/03/28/221242/a-new-divide-in-social-networks/
- https://fortune.com/2008/03/21/googles-opensocial-open-for-business/
- https://www.googlewatchblog.de/2007/08/endlich-orkut-bekommt-ein-neues-design/ (23/08/2007)
- https://canaltech.com.br/games/que-fim-levou-o-colheita-feliz-216843/
- https://www.tecmundo.com.br/redes-sociais/4058-desenvolvedora-do-colheita-feliz-lanca-mais-tres-jogos-para-orkut.htm (não lido; redireciona para estadao.com.br, bloqueado)
- https://www.mobiletime.com.br/noticias/17/10/2011/vostu-lanca-versao-movel-do-mini-fazenda-em-html5-e-wap/

**Pistas (Wikipedia):**

- https://en.wikipedia.org/wiki/Orkut
- https://en.wikipedia.org/wiki/Vostu
- https://en.wikipedia.org/wiki/OpenSocial
