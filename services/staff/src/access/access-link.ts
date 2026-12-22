import { createToken, inFuture } from '@orkult/service-kit';
import type { PoolClient } from 'pg';
import type { Sealed } from '../codes/sealed.js';
import { newCodeKey } from '../codes/totp.js';

export type NewLink = { token: string; expiresAt: Date };

/**
 * A link that lets this person choose a password and connect a phone. Whatever opened the panel
 * for them until now stops at once: the password, the phone, the sessions and the link before.
 */
export async function giveNewAccess(
  transaction: PoolClient,
  sealed: Sealed,
  memberId: string,
  lifetimeMs: number,
): Promise<NewLink> {
  const { token, hash } = createToken();
  const expiresAt = inFuture(lifetimeMs);
  await transaction.query(
    'UPDATE members SET password_hash = NULL, code_key = NULL WHERE id = $1',
    [memberId],
  );
  await transaction.query('DELETE FROM sessions WHERE member_id = $1', [memberId]);
  await transaction.query(
    `INSERT INTO access_links (member_id, token_hash, code_key, expires_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (member_id) DO UPDATE SET
       token_hash = excluded.token_hash, code_key = excluded.code_key,
       expires_at = excluded.expires_at`,
    [memberId, hash, sealed.seal(newCodeKey(), memberId), expiresAt],
  );
  return { token, expiresAt };
}
