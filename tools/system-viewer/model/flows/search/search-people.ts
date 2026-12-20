import { defineFlow } from '../../nodes.ts';

export default defineFlow({
  id: 'search-people',
  title: 'Pesquisar pessoas',
  domain: 'search',
  teaser: 'Por que a sua amiga aparece primeiro quando você pesquisa um nome?',
  summary:
    'O Caio pesquisa "ana paula" na aba de usuários. A Busca pega no OpenSearch os 192 nomes que mais combinam, com um empurrão para quem mora perto dele, e pergunta ao Amigos, de uma vez só, qual a relação do Caio com cada um. Amigos sobem para o topo, depois amigos de amigos, e a página mostra os 12 primeiros.',
  steps: [
    {
      from: 'web',
      to: 'envoy',
      kind: 'request',
      chapter: 'Pesquisar pela aba de usuários',
      label: 'GET /search',
      detail:
        'O Caio escreve "ana paula" na caixa "pesquisa do orkult", no cabeçalho, e depois clica na aba "usuários".',
      after: [],
      payload: { q: 'ana paula', tab: 'people', page: 1 },
    },
    {
      from: 'envoy',
      to: 'api',
      kind: 'request',
      label: 'rota /search',
      detail: 'O Gateway (Envoy) confere o cadeado da conexão (TLS) e o limite por endereço de rede, e entrega o pedido à API do site.',
      effect: { type: 'checks', checks: ['conexão cifrada (TLS)', 'limite por IP ok', 'rota → API do site'] },
    },
    {
      from: 'api',
      to: 'accounts',
      kind: 'request',
      label: 'de quem é o cookie?',
      detail: 'A API pergunta às Contas de quem é o cookie de sessão. Só quem está logado pesquisa.',
      payload: { sessionHash: 'sha256:2b9f…' },
    },
    {
      from: 'accounts',
      to: 'api',
      kind: 'response',
      label: 'é o Caio',
      detail: 'Sessão válida: é o Caio, conta ativa.',
      payload: { user: 'uid:44190', status: 'active' },
    },
    {
      from: 'api',
      to: 'search',
      kind: 'request',
      chapter: 'Achar pelo texto',
      label: 'gRPC Search',
      detail:
        'A API chama a Busca por gRPC com o texto, a aba, a página e quem pesquisa. Nenhum outro serviço fala com o OpenSearch: ele é só da Busca.',
      payload: { viewerId: 'uid:44190', query: 'ana paula', tab: 'PEOPLE', page: 1, filters: {} },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'read',
      label: 'onde o Caio mora',
      detail:
        'Para dar pontos a quem mora perto, a Busca lê o próprio documento do Caio no índice de pessoas. Só tem a cidade se ele a mostra para todos; se não mostra, ninguém ganha esse empurrão.',
      payload: { index: 'people', id: '44190' },
      effect: { type: 'index', index: 'people', doc: 'uid:44190 · Campinas, SP, BR' },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'read',
      label: 'os 192 primeiros',
      detail:
        'O índice guarda os nomes sem acento e em minúsculas, então "ana paula" acha "Ana Paula". Todas as palavras precisam estar no nome. Morar na mesma cidade, estado ou país soma pontos, e contas excluídas ficam de fora.',
      payload: {
        index: 'people',
        must: { match: { name: { query: 'ana paula', operator: 'and' } } },
        should: { city: 1.5, state: 0.5, country: 0.5 },
        must_not: { gone: true },
        size: 192,
      },
    },
    {
      from: 'opensearch',
      to: 'search',
      kind: 'response',
      label: '192 de mais de 1.000',
      detail:
        'Voltam os 192 que mais combinam. O total só é contado até mil, como a paginação de 2008. Por enquanto a ordem é só de texto e lugar: a amiga do Caio pode estar no 140º lugar.',
      payload: { total: 'mais de 1.000', hits: ['uid:31402', 'uid:88120', 'uid:70315', '… 189 mais'] },
    },
    {
      from: 'search',
      to: 'friends',
      kind: 'request',
      chapter: 'Amigos primeiro',
      label: 'gRPC RelationsAmong',
      detail:
        'Uma chamada só, em lote, ao serviço de Amigos: quem desses 192 é amigo do Caio, e quem é amigo de um amigo? Uma chamada por pessoa seriam 192 idas e voltas.',
      payload: { viewerId: 'uid:44190', userIds: ['uid:31402', 'uid:88120', '… 190 mais'] },
    },
    {
      from: 'friends',
      to: 'postgres',
      kind: 'read',
      label: 'uma consulta só',
      detail: 'O Amigos responde com uma consulta só no banco dele, cruzando os 192 com as amizades do Caio e as dos amigos dele.',
      effect: { type: 'row', table: 'friends.friendships', row: { user_id: 44190, friend_id: 31402 } },
    },
    {
      from: 'friends',
      to: 'search',
      kind: 'response',
      label: 'amigo, amigo de amigo…',
      detail:
        'A Busca reordena em faixas: amigos, depois amigos de amigos, depois o resto. Dentro de cada faixa fica a ordem do OpenSearch. Se o Amigos não responder, a pesquisa segue sem essa ordem, em vez de falhar.',
      payload: { friendIds: ['uid:31402'], friendOfFriendIds: ['uid:70315', '… 8 mais'] },
      effect: { type: 'checks', checks: ['faixa 1: 1 amiga', 'faixa 2: 9 amigos de amigos', 'faixa 3: 182 sem relação'] },
    },
    {
      from: 'search',
      to: 'api',
      kind: 'response',
      label: '12 primeiros',
      detail:
        'A Busca devolve a página 1: 12 resultados, como em 2008, cada um com o lugar e a relação, mais os países e idiomas para os filtros da direita. Há muitos resultados, então não vem o "Você quis dizer", que só surge quando quase nada combina.',
      payload: { total: 1_000, more: true, results: ['uid:31402 · amiga', 'uid:70315 · amigo de amigo', '…'], countries: ['BR', 'PT'] },
    },
    {
      from: 'api',
      to: 'profile',
      kind: 'request',
      label: 'gRPC GetCards',
      detail: 'O nome e a foto de cada um vêm na hora, do Perfil. O índice não guarda foto, e um nome trocado aparece certo mesmo antes de o índice saber.',
      payload: { userIds: ['uid:31402', 'uid:70315', '… 10 mais'] },
    },
    {
      from: 'api',
      to: 'web',
      kind: 'response',
      label: '200 · resultados',
      detail:
        'A página mostra "Resultados 1 - 12 de mais de 1000", a Ana no topo com "amigo(a)" e os filtros à direita (tipo, local, idioma). "refinar os resultados" abre sexo, idade, relacionamento, filhos e orientação sexual. A paginação vai até o resultado 1.000.',
    },
  ],
});
