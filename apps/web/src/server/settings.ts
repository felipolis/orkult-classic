import { z } from 'zod';

const settings = z.object({
  /** Where the Contas service answers, such as "127.0.0.1:4711". */
  ACCOUNTS_ADDRESS: z.string().min(1),
  PROFILES_ADDRESS: z.string().min(1),
  FRIENDS_ADDRESS: z.string().min(1),
  SCRAPS_ADDRESS: z.string().min(1),
  MEDIA_ADDRESS: z.string().min(1),
  COMMUNITIES_ADDRESS: z.string().min(1),
  SEARCH_ADDRESS: z.string().min(1),
  NOTIFICATIONS_ADDRESS: z.string().min(1),
  MESSAGES_ADDRESS: z.string().min(1),
  CHAT_ADDRESS: z.string().min(1),
  EVENTS_ADDRESS: z.string().min(1),
  APPS_ADDRESS: z.string().min(1),
  /** The squares of the map, as "https://tile.example/{z}/{x}/{y}.png". */
  MAP_TILES_URL: z.url({ protocol: /^https$/ }).refine((url) => /\{z\}.*\{x\}.*\{y\}/.test(url)),
  /** What people type to get here, such as "https://orkult.example". */
  SITE_URL: z.url({ protocol: /^https?$/ }),
});

export function readSettings() {
  const result = settings.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
