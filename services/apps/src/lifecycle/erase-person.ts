import { Injectable } from '@nestjs/common';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { AppDataStore } from '../bridge/app-data-store.js';
import { announceUnlisted } from '../catalog/listing.js';
import { StaffService } from '../staff/staff.service.js';

/**
 * Someone left Orkult: their apps, their data in each, their ratings and counts go; the apps
 * they made go off the air, and everyone's data in those with them. Of those apps only the
 * address and title stay, with no one behind them. Erasing twice changes nothing.
 */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly pool: Pool,
    private readonly data: AppDataStore,
    private readonly staff: StaffService,
  ) {}

  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // Waits for an app being added or written to by them, and is seen by those after.
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      await this.data.forgetPerson(userId);
      for (const table of ['additions', 'reviews', 'activities', 'app_messages']) {
        await transaction.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
      }
      const { rows } = await transaction.query<{ id: string; was: string }>(
        `UPDATE apps a SET state = 'taken_down', draft = NULL
         FROM (SELECT id, state AS was FROM apps WHERE developer_id = $1 AND state <> 'taken_down'
               FOR UPDATE) old
         WHERE a.id = old.id RETURNING a.id, old.was`,
        [userId],
      );
      for (const app of rows) {
        if (app.was === 'approved') await announceUnlisted(transaction, app.id);
      }
      await transaction.query(
        `UPDATE apps SET developer_id = NULL, author = '', description = '', refusal = '',
           thumbnail_url = '', screenshot_url = '', draft = NULL
         WHERE developer_id = $1`,
        [userId],
      );
    });
    await this.staff.sweep();
  }
}
