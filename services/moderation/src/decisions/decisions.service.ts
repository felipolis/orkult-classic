import { Injectable } from '@nestjs/common';
import {
  Action,
  DecideDenial,
  type ModerationEvent as Decision,
  ModerationEvent,
} from '@orkult/contracts/moderation';
import { actionsFor } from '@orkult/contracts/moderation-actions';
import { contentKey } from '@orkult/contracts/moderation-rules';
import type { Content } from '@orkult/contracts/reports';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { Audit } from '../audit/audit.js';
import { uninvolved } from '../cases/uninvolved.js';
import { AccountsClient } from '../people/accounts.client.js';

/** How the record names each action. */
const NAMES: Record<Exclude<Action, Action.ACTION_UNSPECIFIED | Action.UNRECOGNIZED>, string> = {
  [Action.ACTION_REMOVE]: 'removed',
  [Action.ACTION_MARK_UNSAFE]: 'marked unsafe',
  [Action.ACTION_MARK_SAFE]: 'marked safe',
  [Action.ACTION_SUSPEND]: 'suspended',
  [Action.ACTION_REMOVE_ACCOUNT]: 'removed the account',
  [Action.ACTION_DISMISS]: 'dismissed',
};

const NOTHING_DONE: readonly Action[] = [Action.ACTION_DISMISS, Action.ACTION_MARK_SAFE];

export type Decide = {
  staffId: string;
  caseId: string;
  action: keyof typeof NAMES;
  suspendUntil?: Date;
  note: string;
};

/**
 * What the staff decide. Moderação only writes it down and announces it: the service that owns
 * the content erases or marks it, and Contas suspends or removes the account.
 */
@Injectable()
export class DecisionsService {
  constructor(
    private readonly pool: Pool,
    private readonly audit: Audit,
    private readonly accounts: AccountsClient,
  ) {}

  /**
   * The case stays locked from the first look to the record, Contas included: a second tab, or
   * whoever takes the case after a release, waits and then finds it decided.
   */
  async decide({ staffId, caseId, action, suspendUntil, note }: Decide) {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{
        content: Content;
        takenBy: string | null;
        decided: boolean;
        involved: boolean;
        reporterIds: string[];
      }>(
        `SELECT json_build_object('kind', kind, 'id', content_id,
                  'authorId', coalesce(author_id::text, ''), 'placeId', place_id) AS content,
                taken_by::text AS "takenBy", decision IS NOT NULL AS decided,
                NOT ${uninvolved('$2')} AS involved,
                ARRAY(SELECT DISTINCT reporter_id::text FROM reports
                      WHERE case_id = cases.id AND reporter_id IS NOT NULL
                        AND reported_at >= cases.opened_at) AS "reporterIds"
         FROM cases WHERE id = $1 FOR UPDATE`,
        [caseId, staffId],
      );
      const found = rows[0];
      if (!found) return DecideDenial.DECIDE_DENIAL_NOT_TAKEN;
      if (found.decided) return DecideDenial.DECIDE_DENIAL_ALREADY_DECIDED;
      // Someone of the staff may report what they are deciding: it is another's from then on.
      if (found.takenBy !== staffId || found.involved) return DecideDenial.DECIDE_DENIAL_NOT_TAKEN;
      const { content, reporterIds } = found;
      if (!actionsFor(content).includes(action)) return DecideDenial.DECIDE_DENIAL_NOT_FOR_THIS;
      // An account that is gone can be neither suspended nor removed: nothing is written.
      const done =
        action === Action.ACTION_SUSPEND && suspendUntil
          ? await this.accounts.suspend(content.authorId, suspendUntil)
          : action === Action.ACTION_REMOVE_ACCOUNT
            ? await this.accounts.remove(content.authorId)
            : true;
      if (!done) return DecideDenial.DECIDE_DENIAL_NOT_FOR_THIS;

      await transaction.query(
        'UPDATE cases SET decision = $2, decided_at = now(), taken_by = NULL WHERE id = $1',
        [caseId, action],
      );
      const until = suspendUntil ? ` until ${suspendUntil.toISOString()}` : '';
      await this.audit.write(transaction, {
        staffId,
        what: `${NAMES[action]}${until}`,
        caseId,
        note,
      });
      if (action === Action.ACTION_REMOVE) {
        await tell(transaction, content, { $case: 'removed', value: { content } });
      }
      if (action === Action.ACTION_MARK_UNSAFE || action === Action.ACTION_MARK_SAFE) {
        const unsafe = action === Action.ACTION_MARK_UNSAFE;
        await tell(transaction, content, { $case: 'marked', value: { content, unsafe } });
      }
      if (reporterIds.length) {
        await tell(transaction, content, {
          $case: 'closed',
          value: { kind: content.kind, reporterIds, acted: !NOTHING_DONE.includes(action) },
        });
      }
      return undefined;
    });
  }
}

async function tell(
  transaction: PoolClient,
  content: Content,
  event: NonNullable<Decision['event']>,
): Promise<void> {
  await announce(transaction, {
    topic: 'moderation',
    key: contentKey(content.kind, content.id),
    payload: ModerationEvent.encode({ event }).finish(),
  });
}
