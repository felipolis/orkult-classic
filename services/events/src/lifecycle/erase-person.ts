import { Injectable } from '@nestjs/common';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { EVENT_COLUMNS, type EventRow, PAST } from '../events/event-row.js';
import { EventsService } from '../events/events.service.js';

/**
 * Someone left Orkult: the events of theirs still to come are cancelled, and their guests told,
 * as if they had cancelled them; then all their events go, past ones too, with what they wrote
 * in them (Mídia takes the albums away likewise). They are taken off every guest list. Erasing
 * twice changes nothing.
 */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly pool: Pool,
    private readonly events: EventsService,
  ) {}

  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // Waits for an event being made by them, or one they are joining, and is seen by those after.
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      const { rows } = await transaction.query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events e
         WHERE e.owner_id = $1 AND e.cancelled_at IS NULL AND NOT ${PAST}
         ORDER BY e.id FOR UPDATE`,
        [userId],
      );
      for (const event of rows) await this.events.cancelHeld(transaction, event);
      await transaction.query('DELETE FROM events WHERE owner_id = $1', [userId]);
      await transaction.query('DELETE FROM guests WHERE user_id = $1', [userId]);
    });
  }
}
