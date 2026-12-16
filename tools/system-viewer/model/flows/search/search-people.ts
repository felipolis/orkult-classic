import { defineFlow } from '../../nodes.ts';

export default defineFlow({
  id: 'search-people',
  title: 'Pesquisar pessoas',
  domain: 'search',
  teaser: 'Por que a sua amiga aparece primeiro quando você pesquisa um nome?',
  summary:
    'O Caio digita "ana paula" na caixa de pesquisa do topo. A Busca pega no OpenSearch os 200 nomes que mais combinam com o texto e pergunta ao Amigos, de uma vez só, qual a relação do Caio com cada um. Amigos sobem para o topo, depois amigos de amigos, e a página mostra os 12 primeiros.',
  steps: [
    {
      from: 'web',
      to: 'envoy',
      kind: 'request',
      chapter: 'Pesquisar pela caixa do topo',
      label: 'GET /search',
      detail:
        'O Caio escreve "ana paula" na caixa "pesquisa do orkut", no cabeçalho, e aperta Enter. A aba que abre é a de usuários.',
      after: [],
      payload: { q: 'ana paula', aba: 'usuarios', pagina: 1 },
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
      detail: 'A API pergunta às Contas de quem é o cookie de sessão. Junto vem a opção do filtro de segurança, que mora nas configurações gerais da conta.',
      payload: { sessionHash: 'sha256:2b9f…', deadline: '1s' },
    },
    {
      from: 'accounts',
      to: 'api',
      kind: 'response',
      label: 'é o Caio',
      detail: 'Sessão válida: é o Caio, conta ativa. O filtro de segurança dele está ligado, como vem por padrão.',
      payload: { user: 'uid:44190', status: 'active', safeFilter: true },
    },
    {
      from: 'api',
      to: 'search',
      kind: 'request',
      chapter: 'Achar pelo texto',
      label: 'gRPC SearchPeople',
      detail: 'A API chama o serviço Busca por gRPC com o texto, quem pesquisa e o filtro. Nenhum outro serviço fala com o OpenSearch: ele é só da Busca.',
      payload: { viewer: 'uid:44190', q: 'ana paula', page: 1, safeFilter: true },
    },
    {
      from: 'search',
      to: 'redis',
      kind: 'read',
      label: 'onde o Caio mora',
      detail:
        'Para dar pontos a quem mora perto, a Busca precisa da cidade do Caio. Ela vem do Perfil por gRPC e fica guardada no Redis, então quase sempre já está à mão.',
      effect: { type: 'cache', key: 'search:loc:44190', op: 'get', value: 'Campinas · SP · Brasil' },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'read',
      label: 'top 200 por texto',
      detail:
        'O OpenSearch procura no índice de pessoas com o analisador de português, que ignora acentos. Só o nome conta sempre; campos como cidade só servem de filtro se a pessoa os mostra para todos.',
      payload: { index: 'people', query: { match: { name: 'ana paula' } }, filter: { unsafe: false }, size: 200 },
    },
    {
      from: 'opensearch',
      to: 'search',
      kind: 'response',
      label: '200 de 3.412',
      detail: 'Voltam os 200 que mais combinam com o texto, de um total exato de 3.412. Por enquanto a ordem é só de texto: a amiga do Caio pode estar lá no 140º lugar.',
      payload: { total: 3_412, hits: ['uid:31402', 'uid:88120', 'uid:70315', '… 197 mais'] },
    },
    {
      from: 'search',
      to: 'friends',
      kind: 'request',
      chapter: 'Amigos primeiro',
      label: 'relação com os 200',
      detail:
        'Uma chamada só, em lote, ao serviço de Amigos: qual a relação do Caio com cada um dos 200? Uma chamada por pessoa seriam 200 idas e voltas.',
      payload: { viewer: 'uid:44190', others: ['uid:31402', 'uid:88120', '… 198 mais'] },
    },
    {
      from: 'friends',
      to: 'search',
      kind: 'response',
      label: 'amigo, amigo de amigo…',
      detail:
        'O Amigos responde para cada um: amigo, amigo de amigo ou ninguém. A Busca reordena em faixas e, dentro de cada faixa, soma pontos para a mesma cidade, depois estado, depois país.',
      payload: { 'uid:31402': 'friend', 'uid:70315': 'friend_of_friend', 'uid:88120': 'none' },
      effect: {
        type: 'checks',
        checks: ['faixa 1: 1 amiga (Ana)', 'faixa 2: 9 amigos de amigos', 'faixa 3: 190 sem relação', 'mesma cidade sobe dentro da faixa'],
      },
    },
    {
      from: 'search',
      to: 'api',
      kind: 'response',
      label: '12 primeiros',
      detail:
        'A Busca devolve a página 1: 12 resultados, como em 2008. Há muitos resultados, então não aparece o "Você quis dizer", que só surge quando quase nada combina.',
      payload: { total: 3_412, page: 1, perPage: 12, results: ['Ana Paula (amiga)', 'Ana Paula M. (amiga de amigo)', '…'] },
    },
    {
      from: 'api',
      to: 'web',
      kind: 'response',
      label: '200 · resultados',
      detail:
        'A página mostra os resultados 1 a 12 de 3.412, a Ana no topo e os filtros à direita (idioma, país, gênero, idade). A paginação numerada vai até o resultado 1.000.',
    },
  ],
});
