import { Injectable } from '@nestjs/common';
import type { EmailChoice, Settings } from '@orkult/contracts/notifications';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { type ChosenKind, choiceByEnum, EMAIL_CHOICES } from './email-choices.js';

type UpdateSettings = Omit<Settings, 'emails'>;
type UpdateChoices = Omit<UpdateSettings, 'updatesGroupId'>;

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
              updates_group_id::text AS "updatesGroupId"
       FROM settings WHERE user_id = $1`,
      [userId],
    );
    const [row] = rows;
    return {
      hideMyUpdates: row?.hideMyUpdates ?? false,
      hideFriendsUpdates: row?.hideFriendsUpdates ?? false,
      ...(row?.updatesGroupId ? { updatesGroupId: row.updatesGroupId } : {}),
    };
  }

  /** Leaves the group of the home as it is. */
  async saveUpdates(userId: string, choices: UpdateChoices): Promise<void> {
    await this.pool.query(
      `INSERT INTO settings (user_id, hide_my_updates, hide_friends_updates) VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET
         hide_my_updates = excluded.hide_my_updates,
         hide_friends_updates = excluded.hide_friends_updates`,
      [userId, choices.hideMyUpdates, choices.hideFriendsUpdates],
    );
  }

  /** Leaves the other choices as they are. */
  async chooseGroup(userId: string, groupId: string | undefined): Promise<void> {
    await this.pool.query(
      `INSERT INTO settings (user_id, updates_group_id) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET updates_group_id = excluded.updates_group_id`,
      [userId, groupId ?? null],
    );
  }

  async emailsOf(userId: string): Promise<EmailChoice[]> {
    const { rows } = await this.pool.query<{ kind: string; wanted: boolean }>(
      'SELECT kind, wanted FROM email_choices WHERE user_id = $1',
      [userId],
    );
    const chosen = new Map(rows.map(({ kind, wanted }) => [kind, wanted]));
    return EMAIL_CHOICES.map(({ kind, choice, wanted }) => ({
      kind: choice,
      wanted: chosen.get(kind) ?? wanted,
    }));
  }

  /** Kinds left out keep what they were. */
  async saveEmails(userId: string, choices: EmailChoice[]): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      for (const { kind, wanted } of choices) {
        const known = choiceByEnum(kind);
        if (known) await setChoice(transaction, userId, known.kind, wanted);
      }
    });
  }

  /** Nothing for someone who left: their choices went with them. */
  async turnOff(userId: string, kind: ChosenKind): Promise<void> {
    await this.pool.query(
      `INSERT INTO email_choices (user_id, kind, wanted)
       SELECT $1, $2, false WHERE NOT EXISTS (SELECT FROM erased_users WHERE user_id = $1)
       ON CONFLICT (user_id, kind) DO UPDATE SET wanted = false`,
      [userId, kind],
    );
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

  /** In the erasing of the person. */
  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await transaction.query('DELETE FROM settings WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM email_choices WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM email_limits WHERE user_id = $1', [userId]);
    });
  }
}

async function setChoice(
  client: Pick<Pool, 'query'>,
  userId: string,
  kind: ChosenKind,
  wanted: boolean,
): Promise<void> {
  await client.query(
    `INSERT INTO email_choices (user_id, kind, wanted) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, kind) DO UPDATE SET wanted = excluded.wanted`,
    [userId, kind, wanted],
  );
}
