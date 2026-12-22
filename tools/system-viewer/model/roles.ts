// What each piece does, in words a newcomer understands. Shown on the cards.
import type { NodeId } from './nodes.ts';

export const roles: Record<NodeId, string> = {
  // ── in the browser ──
  web: 'Mostra o Orkult no navegador, igual a 2008',
  admin: 'Deixa a equipe cuidar de denúncias e apps',
  appframe: 'Roda um app isolado dentro da página',

  // ── the door ──
  envoy: 'Porta de entrada: cadeado, rotas e limites',
  api: 'Monta as páginas e chama os serviços',

  // ── events ──
  kafka: 'Guarda cada acontecimento em ordem',
  debezium: 'Leva à fila o que foi gravado no banco',

  // ── databases ──
  postgres: 'Guarda contas, amizades e comunidades com cuidado',
  cassandra: 'Guarda o volume gigante: recados, mensagens, chat',

  // ── cache and search ──
  redis: 'Guarda à mão o que é lido toda hora e espalha avisos',
  opensearch: 'Acha pessoas, comunidades, tópicos e apps',

  // ── files ──
  s3: 'Guarda as fotos e outros arquivos',

  // ── e-mail ──
  mailpit: 'Recebe os e-mails do Orkult para conferir',

  // ── outside ──
  youtube: 'Fornece o título e o player dos vídeos',
  nominatim: 'Transforma o endereço do evento num ponto',
  osmtiles: 'Fornece os quadradinhos do mapa',
  gnews: 'Mostra as notícias quando a pessoa clica',
  appserver: 'Guarda as partidas do jogo da velha',
  feedsite: 'Publica as novidades de um blog ou site',

  // ── people and search ──
  accounts: 'Cuida do cadastro, do login e das sessões',
  profile: 'Guarda o perfil, as visitas e o status',
  friends: 'Guarda amizades, pedidos e quem é ignorado',
  search: 'Encontra pessoas, comunidades, tópicos e apps',

  // ── conversations ──
  scraps: 'Guarda os recados e os depoimentos',
  messages: 'Entrega mensagens privadas, uma cópia por pessoa',
  chat: 'Leva o bate-papo e mostra quem está on-line',

  // ── together ──
  communities: 'Cuida das comunidades, do fórum e das enquetes',
  media: 'Guarda álbuns, fotos, marcações e vídeos',
  events: 'Cuida dos eventos, convites e respostas',
  apps: 'Instala os apps e responde aos pedidos deles',

  // ── notices and care ──
  notifications: 'Monta as atualizações, os avisos e os e-mails',
  realtime: 'Empurra novidades para cada aba aberta',
  moderation: 'Recebe denúncias e aplica as decisões da equipe',
  staff: 'Diz quem é da equipe, com que papel, e abre o painel',
};
