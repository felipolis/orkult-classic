/**
 * Every service that keeps something about a person, and so erases it when the account is
 * deleted and confirms on "accounts.erasures". Contas waits for all of them.
 */
export const ERASING_SERVICES = [
  'profiles',
  'friends',
  'scraps',
  'media',
  'communities',
  'search',
  'notifications',
  'messages',
  'chat',
  'events',
  'moderation',
  'apps',
] as const;

export type ErasingService = (typeof ERASING_SERVICES)[number];

/** Topic of the confirmations. */
export const ERASURES_TOPIC = 'accounts.erasures';
