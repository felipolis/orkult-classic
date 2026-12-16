// Every flow, grouped by domain in the order the picker shows them.
import type { Flow, FlowDomain } from '../schema.ts';
import { flows as accounts } from './accounts/index.ts';
import { flows as apps } from './apps/index.ts';
import { flows as chat } from './chat/index.ts';
import { flows as communities } from './communities/index.ts';
import { flows as events } from './events/index.ts';
import { flows as friends } from './friends/index.ts';
import { flows as media } from './media/index.ts';
import { flows as messages } from './messages/index.ts';
import { flows as moderation } from './moderation/index.ts';
import { flows as profile } from './profile/index.ts';
import { flows as resilience } from './resilience/index.ts';
import { flows as scraps } from './scraps/index.ts';
import { flows as search } from './search/index.ts';
import { flows as updates } from './updates/index.ts';

export const domainLabels: Record<FlowDomain, string> = {
  accounts: 'Contas e login',
  profile: 'Perfil',
  friends: 'Amigos',
  scraps: 'Recados e depoimentos',
  messages: 'Mensagens',
  communities: 'Comunidades',
  media: 'Fotos e vídeos',
  updates: 'Atualizações e avisos',
  search: 'Busca',
  chat: 'Bate-papo',
  events: 'Eventos',
  moderation: 'Moderação e privacidade',
  apps: 'Apps e jogos',
  resilience: 'Quando algo falha',
};

export const flows: readonly Flow[] = [
  ...accounts,
  ...profile,
  ...friends,
  ...scraps,
  ...messages,
  ...communities,
  ...media,
  ...updates,
  ...search,
  ...chat,
  ...events,
  ...moderation,
  ...apps,
  ...resilience,
];
