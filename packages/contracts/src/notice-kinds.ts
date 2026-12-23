/**
 * The notices that may also arrive as a message on Orkult (Help 11830, March 2008). Notificações
 * says which one, Mensagens keeps it, and the site writes it.
 */
export const NOTICE_KINDS = [
  'scrap',
  'friendRequest',
  'friendAccepted',
  'testimonial',
  'photoTag',
  'crushMatch',
  'teaser',
  'eventInvite',
  'eventChanged',
  'eventCancelled',
  'fan',
  'communityInvite',
] as const;

export type NoticeKind = (typeof NOTICE_KINDS)[number];
