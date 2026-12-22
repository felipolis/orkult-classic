// Every piece outside our microservices: the site, the door, data and the
// outside services. The microservices come from orkult.d2 (generated/services.ts).
import { serviceGroups, services } from './generated/services.ts';
import type { Flow, NodeGroup, SystemNode } from './schema.ts';

const otherGroups = [
  { id: 'site', label: 'Navegador', column: 'clients' },
  { id: 'door', label: 'Porta única', column: 'edge' },
  { id: 'events', label: 'Eventos', column: 'data' },
  { id: 'databases', label: 'Bancos', column: 'data' },
  { id: 'fast', label: 'Cache e busca', column: 'data' },
  { id: 'files', label: 'Arquivos', column: 'data' },
  { id: 'mail', label: 'E-mail', column: 'outside' },
  { id: 'outside', label: 'Fora do Orkult', column: 'outside' },
] as const satisfies readonly NodeGroup[];

const otherNodes = [
  // ── in the browser ──
  { id: 'web', label: 'site', tech: 'Next.js', kind: 'client', lang: 'ts', group: 'site', lines: ['visual castro de dez/2008', 'atualiza ao vivo pelo SSE'] },
  { id: 'admin', label: 'Painel de moderação', tech: 'Next.js', kind: 'client', lang: 'ts', group: 'site', lines: ['endereço e contas só da equipe', 'casos, apps, equipe e registro'] },
  { id: 'appframe', label: 'App no iframe', tech: 'OpenSocial 0.8 (JS)', kind: 'client', lang: 'ts', group: 'site', lines: ['outro domínio, isolado', 'fala pela ponte postMessage'] },

  // ── the door ──
  { id: 'envoy', label: 'Gateway', tech: 'Envoy', kind: 'edge', group: 'door', lines: ['TLS, rotas, limite por IP', 'a única porta aberta'] },
  { id: 'api', label: 'API', tech: 'Next.js · BFF', kind: 'edge', lang: 'ts', group: 'door', lines: ['monta cada página', 'chama os serviços via gRPC'] },

  // ── events ──
  { id: 'kafka', label: 'Fila de eventos', tech: 'Kafka (KRaft)', kind: 'queue', group: 'events', lines: ['guarda e deixa reler', 'um tópico por assunto'] },
  { id: 'debezium', label: 'Banco → fila', tech: 'Debezium', kind: 'queue', group: 'events', lines: ['lê a caixa de saída (outbox)', 'o aviso sai junto com o dado'] },

  // ── databases ──
  { id: 'postgres', label: 'PostgreSQL', tech: 'Postgres', kind: 'store', group: 'databases', lines: ['contas, amizades, comunidades', 'um banco por serviço'] },
  { id: 'cassandra', label: 'Cassandra', tech: 'Cassandra', kind: 'store', group: 'databases', lines: ['recados, mensagens, visitas', 'atualizações e chat'] },

  // ── cache and search ──
  { id: 'redis', label: 'Redis', tech: 'Redis', kind: 'cache', group: 'fast', lines: ['cache, contadores e limites', 'últimos avisos, por 10 min'] },
  { id: 'opensearch', label: 'Busca', tech: 'OpenSearch', kind: 'search', group: 'fast', lines: ['pessoas, comunidades', 'tópicos e apps'] },

  // ── files ──
  { id: 's3', label: 'Arquivos', tech: 'API S3 · SeaweedFS', kind: 'files', group: 'files', lines: ['fotos em vários tamanhos', 'o banco guarda só a chave'] },

  // ── e-mail ──
  { id: 'mailpit', label: 'E-mail', tech: 'SMTP · Mailpit', kind: 'infra', group: 'mail', lines: ['captura todos os e-mails', 'ninguém de verdade recebe'] },

  // ── outside ──
  { id: 'youtube', label: 'YouTube', tech: 'oEmbed', kind: 'external', group: 'outside', lines: ['título e miniatura do vídeo', 'player embutido'] },
  { id: 'nominatim', label: 'Nominatim', tech: 'OpenStreetMap', kind: 'external', group: 'outside', lines: ['endereço vira ponto no mapa', '1 pedido por segundo'] },
  { id: 'osmtiles', label: 'Mapa', tech: 'tiles do OSM', kind: 'external', group: 'outside', lines: ['quadradinhos do mapa', '© OpenStreetMap'] },
  { id: 'gnews', label: 'Google Notícias', tech: 'link aberto pela pessoa', kind: 'external', group: 'outside', lines: ['o servidor nunca busca'] },
  { id: 'appserver', label: 'Site do app', tech: 'apps/marble-jar', kind: 'external', group: 'outside', lines: ['cartão XML, páginas e servidor', 'nosso, tratado como de fora'] },
  { id: 'feedsite', label: 'Site do feed', tech: 'RSS ou Atom', kind: 'external', group: 'outside', lines: ['endereço digitado pela pessoa', 'lido só pelo Perfil'] },
] as const satisfies readonly SystemNode[];

export const groups: readonly NodeGroup[] = [...otherGroups, ...serviceGroups];
export const nodes: readonly SystemNode[] = [...otherNodes, ...services];

export type NodeId = (typeof otherNodes)[number]['id'] | (typeof services)[number]['id'];

/** Types a flow against the real node ids, so a typo or a removed service fails the build. */
export function defineFlow(flow: Flow<NodeId>): Flow<NodeId> {
  return flow;
}
