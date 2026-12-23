import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JoinOutcome, ValidateOutcome, ValidationDenial } from '@orkult/contracts/communities';
import { ValidationAsked } from '@orkult/contracts/communities-events';
import { VALIDATION_LIFETIME_HOURS, VALIDATIONS_PER_DAY } from '@orkult/contracts/community-rules';
import { announce, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { holdCommunity, placeOf } from '../communities/place.js';
import { admit } from './members.service.js';

const hashOf = (token: string) => createHash('sha256').update(token).digest();

/** The longest address SMTP carries (RFC 5321: a path of 256, brackets included). */
const MAX_ADDRESS_LENGTH = 254;

/**
 * The part after the @ of something shaped like one address, which must be the community's
 * domain or one under it.
 */
function domainOf(address: string): string | undefined {
  if (address.length > MAX_ADDRESS_LENGTH || !/^[^\s@]+@[^\s@]+$/.test(address)) return undefined;
  return address.slice(address.indexOf('@') + 1).toLowerCase();
}

/**
 * "validated - email validation required" (blog, 05/06/2008): the person types an address at the
 * community's domain, and the link sent there takes them in. The address is never kept.
 */
@Injectable()
export class ValidationsService {
  constructor(private readonly pool: Pool) {}

  async ask(
    userId: string,
    communityId: string,
    address: string,
  ): Promise<ValidationDenial | 'sent'> {
    return inTransaction(this.pool, async (transaction) => {
      // One person's links wait for each other, so the day's count is exact.
      await lockPeople(transaction, userId);
      // An edit of the community waits, so no link is made for a domain it is leaving.
      await holdCommunity(transaction, communityId);
      const place = await placeOf(transaction, communityId, userId);
      if (place?.community.access !== 'validated') {
        return ValidationDenial.VALIDATION_DENIAL_NOT_VALIDATED;
      }
      if (place.role) return ValidationDenial.VALIDATION_DENIAL_ALREADY_MEMBER;
      if (place.banned) return ValidationDenial.VALIDATION_DENIAL_BANNED;
      const domain = domainOf(address.trim());
      const wanted = place.community.emailDomain;
      if (!domain || (domain !== wanted && !domain.endsWith(`.${wanted}`))) {
        return ValidationDenial.VALIDATION_DENIAL_WRONG_DOMAIN;
      }
      const { rows } = await transaction.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM validations
         WHERE user_id = $1 AND asked_at > now() - interval '1 day'`,
        [userId],
      );
      if ((rows[0]?.count ?? 0) >= VALIDATIONS_PER_DAY) {
        return ValidationDenial.VALIDATION_DENIAL_TOO_MANY;
      }

      const token = randomBytes(32).toString('base64url');
      await transaction.query(
        `INSERT INTO validations (token_hash, community_id, user_id, expires_at)
         VALUES ($1, $2, $3, now() + $4 * interval '1 hour')`,
        [hashOf(token), communityId, userId, VALIDATION_LIFETIME_HOURS],
      );
      await announce(transaction, {
        topic: 'communities.validations',
        key: userId,
        payload: ValidationAsked.encode({
          userId,
          communityId,
          communityName: place.community.name,
          address: address.trim(),
          token,
        }).finish(),
      });
      return 'sent';
    });
  }

  /**
   * Once, before it expires, and only by the person who asked for it. A change of the community's
   * type or domain takes away the links made before it.
   */
  async validate(
    userId: string,
    token: string,
  ): Promise<{ outcome: ValidateOutcome; communityId: string }> {
    const invalid = { outcome: ValidateOutcome.VALIDATE_OUTCOME_INVALID, communityId: '' };
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      const link = await linkOf(transaction, token, userId, false);
      if (!link) return invalid;
      // The community first, then the link again, as every change of a community does.
      await holdCommunity(transaction, link);
      const communityId = await linkOf(transaction, token, userId, true);
      if (!communityId) return invalid;
      switch (await admit(transaction, communityId, userId)) {
        // The link stays good for when a place is free.
        case JoinOutcome.JOIN_OUTCOME_TOO_MANY:
          return { outcome: ValidateOutcome.VALIDATE_OUTCOME_TOO_MANY, communityId };
        case JoinOutcome.JOIN_OUTCOME_NO_PROFILE:
          return invalid;
      }
      await transaction.query('UPDATE validations SET used = true WHERE token_hash = $1', [
        hashOf(token),
      ]);
      return { outcome: ValidateOutcome.VALIDATE_OUTCOME_JOINED, communityId };
    });
  }
}

/** The community a good link leads to; held, it also is still validated. */
async function linkOf(
  transaction: PoolClient,
  token: string,
  userId: string,
  hold: boolean,
): Promise<string | undefined> {
  const { rows } = await transaction.query<{ communityId: string }>(
    `SELECT v.community_id::text AS "communityId" FROM validations v
     JOIN communities c ON c.id = v.community_id AND c.access = 'validated'
     WHERE v.token_hash = $1 AND v.user_id = $2 AND NOT v.used AND v.expires_at > now()
     ${hold ? 'FOR UPDATE OF v' : ''}`,
    [hashOf(token), userId],
  );
  return rows[0]?.communityId;
}
