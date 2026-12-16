import { defineFlow } from '../../nodes.ts';

export default defineFlow({
  id: 'rebuild-index',
  title: 'Reconstruir o índice de pessoas',
  domain: 'search',
  teaser: 'Como refazer o índice inteiro sem tirar a pesquisa do ar?',
  summary:
    'O job da Busca reconstrói o índice de pessoas, por exemplo depois de uma mudança no analisador de texto. Ele cria um índice novo ao lado do antigo, enche com os dados lidos dos serviços donos e só então troca o apelido "people" de uma vez. A pesquisa nunca fica pela metade, e o índice velho é apagado no fim.',
  steps: [
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      chapter: 'Criar um índice novo ao lado',
      label: 'criar people_v8',
      detail:
        'O job cria um índice novo, vazio, com as regras novas. A pesquisa continua lendo o apelido "people", que ainda aponta para o índice velho, o people_v7.',
      after: [],
      effect: { type: 'index', index: 'people_v8', doc: 'mapeamento novo · 0 documentos' },
      payload: { analyzer: 'português, sem acento', fields: ['name', 'city', 'state', 'country', 'unsafe'] },
    },
    {
      from: 'opensearch',
      to: 'search',
      kind: 'response',
      label: 'índice criado',
      detail: 'O OpenSearch confirma. Ninguém pesquisa nele ainda.',
    },
    {
      from: 'search',
      to: 'profile',
      kind: 'request',
      chapter: 'Ler dos serviços donos',
      label: 'gRPC ListProfiles',
      detail:
        'A Busca não guarda nada que não seja índice. Para reconstruir, ela pede os perfis ao Perfil, o dono deles, em páginas de mil.',
      payload: { pageSize: 1_000, cursor: null },
    },
    {
      from: 'profile',
      to: 'postgres',
      kind: 'read',
      label: 'perfis, mil por vez',
      detail: 'O Perfil lê do banco dele os campos que a pesquisa usa, com a versão de cada perfil e a marca de "inseguro" que a moderação pôs.',
      effect: { type: 'row', table: 'profile.general', row: { user_id: 31402, name: 'Ana Paula Ramos', city: 'São Paulo', version: 57, unsafe: false } },
    },
    {
      from: 'profile',
      to: 'search',
      kind: 'response',
      label: 'mil perfis + cursor',
      detail: 'Voltam mil perfis e um cursor para a próxima página. Campos que a pessoa não mostra para todos não vêm.',
      payload: { profiles: ['uid:31402 v57', 'uid:20871 v112', '… 998 mais'], next: 'cursor:1000' },
    },
    {
      from: 'search',
      to: 'accounts',
      kind: 'request',
      label: 'quem está ativo?',
      detail: 'A Busca confere com as Contas, dona do estado de cada conta, quais desses mil estão ativos. Conta excluída ou removida não volta para o índice.',
      payload: { users: ['uid:31402', 'uid:20871', '… 998 mais'] },
    },
    {
      from: 'accounts',
      to: 'search',
      kind: 'response',
      label: '997 ativos',
      detail: 'Três contas do lote estão removidas ou em exclusão e ficam de fora.',
      effect: { type: 'checks', checks: ['997 ativas', '2 removidas pela moderação', '1 em exclusão'] },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'bulk · 997 documentos',
      detail:
        'Os documentos entram no people_v8 em lote, cada um com a sua versão. O job repete esse ciclo até o cursor acabar.',
      effect: { type: 'index', index: 'people_v8', doc: '997 documentos · lote 1 de 3.140' },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      chapter: 'Trocar o apelido de uma vez',
      label: 'apelido → people_v8',
      detail:
        'Com o índice novo cheio, o job troca o apelido numa operação só: tira do v7 e põe no v8 ao mesmo tempo. Nenhuma pesquisa vê um índice pela metade.',
      effect: { type: 'index', index: 'people', doc: 'apelido: people_v7 → people_v8' },
      payload: { actions: [{ remove: { index: 'people_v7', alias: 'people' } }, { add: { index: 'people_v8', alias: 'people' } }] },
    },
    {
      from: 'opensearch',
      to: 'search',
      kind: 'response',
      label: 'apelido trocado',
      detail: 'Pronto: a próxima pesquisa de qualquer pessoa já lê o people_v8, sem mudar uma linha do código que pesquisa.',
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'apagar people_v7',
      detail: 'O índice velho não serve mais e é apagado. O mesmo caminho vale para os índices de comunidades, tópicos e apps.',
      effect: { type: 'delete', table: 'people_v7', key: 'índice inteiro' },
    },
  ],
});
