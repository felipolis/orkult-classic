import { Injectable } from '@nestjs/common';
import type { EmailChoice, Settings } from '@orkult/contracts/notifications';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { type ChosenKind, choiceByEnum, EMAIL_CHOICES } from './email-choices.js';

type UpdateSettings = Omit<Settings, 'emails'>;
type Alerts = Pick<Settings, 'scrapAlerts'>;
type UpdateChoices = Omit<UpdateSettings, 'updatesGroupId' | 'scrapAlerts'>;

/** The choices of the page "configurações" this service keeps: updates and e-mails. */
@Injectable()
export class SettingsService {
  constructor(private readonly pool: Pool) {}

  async of(userId: string): Promise<Settings> {
    const [updates, emails] = await Promise.all([this.updatesOf(userId), this.emailsOf(userId)]);
    return { ...updates, emails };
  }

  async updatesOf(userId: string): Promise<UpdateSettings> {
    const { rows } = await this.pool.query<UpdateSettings & { updatesGroupId: string | null }>(
      `SELECT hide_my_updates AS "hideMyUpdates", hide_friends_updates AS "hideFriendsUpdates",
              updates_group_id::text AS "updatesGroupId", scrap_alerts AS "scrapAlerts"
       FROM settings WHERE user_id = $1`,
      [userId],
    );
    const [row] = rows;
    return {
      hideMyUpdates: row?.hideMyUpdates ?? false,
      hideFriendsUpdates: row?.hideFriendsUpdates ?? false,
      scrapAlerts: row?.scrapAlerts ?? true,
      ...(row?.updatesGroupId ? { updatesGroupId: row.updatesGroupId } : {}),
    };
  }

  /** Leaves the group of the home as it is. */
  async saveUpdates(userId: string, choices: UpdateChoices): Promise<void> {
    await this.unlessGone(userId, (transaction) =>
      transaction.query(
        `INSERT INTO settings (user_id, hide_my_updates, hide_friends_updates) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET
           hide_my_updates = excluded.hide_my_updates,
           hide_friends_updates = excluded.hide_friends_updates`,
        [userId, choices.hideMyUpdates, choices.hideFriendsUpdates],
      ),
    );
  }

  /** Leaves the other choices as they are. */
  async chooseGroup(userId: string, groupId: string | undefined): Promise<void> {
    await this.unlessGone(userId, (transaction) =>
      transaction.query(
        `INSERT INTO settings (user_id, updates_group_id) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET updates_group_id = excluded.updates_group_id`,
        [userId, groupId ?? null],
      ),
    );
  }

  async emailsOf(userId: string): Promise<EmailChoice[]> {
    const { rows } = await this.pool.query<{
      kind: string;
      wanted: boolean;
      byMessage: boolean | null;
    }>('SELECT kind, wanted, by_message AS "byMessage" FROM email_choices WHERE user_id = $1', [
      userId,
    ]);
    const chosen = new Map(rows.map((row) => [row.kind, row]));
    return EMAIL_CHOICES.map(({ kind, choice, wanted, byMessage }) => ({
      kind: choice,
      wanted: chosen.get(kind)?.wanted ?? wanted,
      byMessage: chosen.get(kind)?.byMessage ?? byMessage,
    }));
  }

  /** The page "notificações", whole. Kinds left out keep what they were. */
  async saveNotices(
    userId: string,
    { emails, scrapAlerts }: Alerts & Pick<Settings, 'emails'>,
  ): Promise<void> {
    await this.unlessGone(userId, async (transaction) => {
      for (const { kind, wanted, byMessage } of emails) {
        const known = choiceByEnum(kind);
        if (known) await setChoice(transaction, userId, known.kind, wanted, byMessage);
      }
      await transaction.query(
        `INSERT INTO settings (user_id, scrap_alerts) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET scrap_alerts = excluded.scrap_alerts`,
        [userId, scrapAlerts],
      );
    });
  }

  /** From the link of an e-mail: the messages on Orkult stay as they were. */
  async turnOff(userId: string, kind: ChosenKind): Promise<void> {
    await this.unlessGone(userId, (transaction) => setChoice(transaction, userId, kind, false));
  }

  /** Of these people, those who chose "ocultar atualizações". */
  async hidingOf(userIds: string[]): Promise<Set<string>> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT user_id::text AS id FROM settings
       WHERE user_id = ANY($1::bigint[]) AND hide_my_updates`,
      [userIds],
    );
    return new Set(rows.map(({ id }) => id));
  }

  /** In the erasing of the person, once they are among the erased. */
  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await transaction.query('DELETE FROM settings WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM email_choices WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM email_limits WHERE user_id = $1', [userId]);
    });
  }

  /**
   * Writes a choice, unless the person left Orkult: their choices went with them. An erasing
   * waits for this and then finds it, or this finds the erasing done.
   */
  private async unlessGone(
    userId: string,
    write: (transaction: PoolClient) => Promise<unknown>,
  ): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      const { rowCount } = await transaction.query('SELECT FROM erased_users WHERE user_id = $1', [
        userId,
      ]);
      if (!rowCount) await write(transaction);
    });
  }
}

async function setChoice(
  client: PoolClient,
  userId: string,
  kind: ChosenKind,
  wanted: boolean,
  byMessage?: boolean,
): Promise<void> {
  await client.query(
    `INSERT INTO email_choices (user_id, kind, wanted, by_message) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, kind) DO UPDATE SET
       wanted = excluded.wanted,
       by_message = coalesce(excluded.by_message, email_choices.by_message)`,
    [userId, kind, wanted, byMessage ?? null],
  );
}
