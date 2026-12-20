import { defineFlow } from '../../nodes.ts';

export default defineFlow({
  id: 'rebuild-index',
  title: 'Reconstruir o índice de pessoas',
  domain: 'search',
  teaser: 'Como refazer o índice inteiro sem tirar a pesquisa do ar?',
  summary:
    'Alguém roda "pnpm search:rebuild people", por exemplo depois de uma mudança no analisador de texto. A Busca cria um índice novo ao lado do antigo, espera todas as cópias dela começarem a gravar nos dois, enche o novo com os perfis lidos do Perfil e só então troca o apelido "people" de uma vez. A pesquisa nunca fica pela metade, e nenhuma mudança feita no meio se perde.',
  steps: [
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      chapter: 'Criar um índice novo ao lado',
      label: 'trava rebuilding-people',
      detail:
        'Antes de tudo, a trava: um índice vazio chamado rebuilding-people. Criar um índice é atômico, então se duas Buscas tentarem juntas, só uma consegue; a outra deixa para ela. Uma trava com mais de uma hora é de quem morreu no meio, e é retomada.',
      after: [],
      effect: { type: 'index', index: 'rebuilding-people', doc: 'trava · criada agora' },
    },
    {
      id: 'create',
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'criar people-1797…',
      detail:
        'O comando cria um índice novo, vazio, com as regras novas, e com o nome marcado pela hora. A pesquisa continua lendo o apelido "people", que ainda aponta para o índice velho. Se o apelido sumir, a própria Busca faz isso sozinha, a cada 30 segundos.',
      effect: { type: 'index', index: 'people-1797798033475', doc: 'regras novas · 0 documentos' },
      payload: { analyzers: ['folded: sem acento', 'words: português', 'suggest: pares e trios de palavras'], max_result_window: 1_000 },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'read',
      label: 'quais índices existem?',
      detail:
        'Toda Busca, a cada 5 segundos, relê a lista de índices "people-*". O comando espera 10 segundos: depois disso, toda mudança que chega pelos eventos é gravada no velho e no novo.',
      effect: { type: 'index', index: 'people-*', doc: 'people-1795… (velho) · people-1797… (novo)' },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'copiar as lápides',
      detail:
        'Primeiro vêm as lápides do índice velho: quem excluiu a conta. O Perfil pode ainda não ter apagado a linha de quem acabou de sair, e a lápide, com a maior versão possível, garante que essa linha não traga a pessoa de volta.',
      effect: { type: 'index', index: 'people-1797798033475', doc: 'uid:51233 · lápide' },
    },
    {
      from: 'search',
      to: 'profile',
      kind: 'request',
      chapter: 'Ler do serviço dono',
      label: 'gRPC ListSearchable',
      detail:
        'A Busca não guarda nada que não seja índice. Para reconstruir, ela pede ao Perfil, o dono dos perfis, o que a pesquisa pode saber de cada um, em páginas de mil.',
      payload: { afterUserId: '', limit: 1_000 },
    },
    {
      from: 'profile',
      to: 'postgres',
      kind: 'read',
      label: 'perfis, mil por vez',
      detail: 'O Perfil lê do banco dele, em ordem de id, cada perfil com o seu número de versão. Campos que a pessoa não mostra para todos ficam de fora.',
      effect: { type: 'row', table: 'profile.general', row: { user_id: 31402, first_name: 'Ana Paula', city: 'São Paulo', place_audience: 'everyone', search_version: 88_457 } },
    },
    {
      from: 'profile',
      to: 'search',
      kind: 'response',
      label: 'mil perfis',
      detail: 'Voltam mil perfis. A próxima página começa depois do último id desta.',
      payload: { profiles: ['uid:31402 · v88.457', 'uid:20871 · v91.020', '… 998 mais'] },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'em lote · mil documentos',
      detail:
        'Os documentos entram no índice novo em lote, cada um com a sua versão. Se um evento já gravou ali uma cópia mais nova da Ana, a cópia da reconstrução é recusada, e a mais nova fica. O comando repete o ciclo até as páginas acabarem.',
      effect: { type: 'index', index: 'people-1797798033475', doc: '1.000 documentos · lote 1' },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      chapter: 'Trocar o apelido de uma vez',
      label: 'apelido → índice novo',
      detail:
        'Com o índice novo cheio, o comando troca o apelido numa operação só: tira do velho e põe no novo ao mesmo tempo. Nenhuma pesquisa vê um índice pela metade.',
      effect: { type: 'index', index: 'people', doc: 'apelido: people-1795… → people-1797…' },
      payload: { actions: [{ remove: { index: 'people-1795…', alias: 'people' } }, { add: { index: 'people-1797…', alias: 'people' } }] },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'apagar o índice velho',
      detail:
        'O índice velho não serve mais e é apagado. Uma Busca que ainda tente gravar nele percebe que ele sumiu, relê a lista e grava no novo. O mesmo caminho vale para comunidades e tópicos, lidos das Comunidades.',
      effect: { type: 'delete', table: 'people-1795…', key: 'índice inteiro' },
    },
    {
      from: 'search',
      to: 'opensearch',
      kind: 'write',
      label: 'soltar a trava',
      detail: 'Por fim a trava é apagada, e a próxima reconstrução pode começar.',
      effect: { type: 'delete', table: 'rebuilding-people', key: 'trava' },
    },
  ],
});
