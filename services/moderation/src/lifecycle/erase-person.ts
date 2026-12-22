import { Injectable } from '@nestjs/common';
import { ContentKind } from '@orkult/contracts/reports';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { NAMED_BY_PEOPLE } from './without-person.js';

/**
 * Someone left Orkult. Their reports stay with the cases, without their name. The cases about
 * what they wrote stay six months from now, open ones still in the queue, so leaving does not
 * escape one; the retention erases them then. Their id leaves the cases wherever it is. The record of the staff keeps its ids: it is
 * what answers for what was done.
 */
@Injectable()
export class ErasePerson {
  constructor(private readonly pool: Pool) {}

  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // A report about them or by them, coming in now, waits and then finds them erased.
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      await transaction.query('UPDATE reports SET reporter_id = NULL WHERE reporter_id = $1', [
        userId,
      ]);
      await transaction.query(
        'UPDATE reports SET genuine_profile_id = NULL WHERE genuine_profile_id = $1',
        [userId],
      );
      // Before the author goes: a chat they reported is theirs too.
      await transaction.query(
        `UPDATE cases SET
           content_id = 'gone:' || gen_random_uuid(),
           evidence_lines = coalesce(
             (SELECT jsonb_agg(
                CASE WHEN line ->> 'authorId' = $1 THEN line || '{"authorId": ""}' ELSE line END
                ORDER BY place)
              FROM jsonb_array_elements(evidence_lines) WITH ORDINALITY AS lines (line, place)),
             '[]')
         WHERE kind = ANY($2::smallint[]) AND $1 = ANY(regexp_split_to_array(content_id, '[:/]'))`,
        [userId, NAMED_BY_PEOPLE],
      );
      await transaction.query(`UPDATE cases SET place_id = '' WHERE kind = $2 AND place_id = $1`, [
        userId,
        ContentKind.CONTENT_KIND_SCRAP,
      ]);
      await transaction.query(
        'UPDATE cases SET author_id = NULL, author_left_at = now() WHERE author_id = $1',
        [userId],
      );
    });
  }
}
