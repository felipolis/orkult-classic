import 'server-only';
import { getAccount } from '@/features/account/session.ts';

/**
 * Whether what the staff marked unsafe, and is not the viewer's own, shows as the special icon.
 * The filter is on unless the person turned it off; a visitor has no setting to turn it off.
 */
export async function hidesUnsafe(unsafe: boolean, ownerId?: string): Promise<boolean> {
  if (!unsafe) return false;
  const account = await getAccount();
  return (account?.safetyFilter ?? true) && account?.userId !== ownerId;
}
