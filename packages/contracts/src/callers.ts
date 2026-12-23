/**
 * Who calls each service. Where the services speak encrypted, each one knows its callers by their
 * certificates and refuses everybody else, so a new caller is written down here first.
 */
export const CALLERS: Readonly<Record<string, readonly string[]>> = {
  accounts: ['web', 'live', 'moderation', 'notifications'],
  apps: ['web', 'moderation', 'search'],
  chat: ['web'],
  communities: ['web', 'messages', 'search'],
  events: ['web', 'media'],
  friends: [
    'web',
    'apps',
    'chat',
    'communities',
    'events',
    'media',
    'messages',
    'notifications',
    'profiles',
    'scraps',
    'search',
  ],
  media: ['web', 'notifications', 'scraps'],
  messages: ['web', 'apps'],
  moderation: ['admin'],
  notifications: ['web'],
  profiles: [
    'web',
    'admin',
    'apps',
    'communities',
    'media',
    'messages',
    'notifications',
    'scraps',
    'search',
  ],
  scraps: ['web'],
  search: ['web'],
  staff: ['admin', 'moderation'],
};
