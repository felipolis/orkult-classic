import { z } from 'zod';

const settings = z.object({
  /** Where the Contas service answers, such as "127.0.0.1:4711". */
  ACCOUNTS_ADDRESS: z.string().min(1),
});

export function readSettings() {
  const result = settings.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
