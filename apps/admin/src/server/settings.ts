import { z } from 'zod';

const settings = z.object({
  /** Where the Equipe service answers, such as "127.0.0.1:4728". */
  STAFF_ADDRESS: z.string().min(1),
  PROFILES_ADDRESS: z.string().min(1),
  MODERATION_ADDRESS: z.string().min(1),
  /** The site the panel looks after, such as "https://orkult.example". */
  SITE_URL: z.url({ protocol: /^https?$/ }),
  /** The panel's own address, such as "https://admin.orkult.example". */
  PANEL_URL: z.url({ protocol: /^https?$/ }),
});

export function readSettings() {
  const result = settings.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
