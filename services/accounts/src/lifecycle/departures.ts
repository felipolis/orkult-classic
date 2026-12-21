import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { LogInDenial } from '@orkult/contracts/accounts';
import { AccountEvent, PersonErased } from '@orkult/contracts/accounts-events';
import { ERASING_SERVICES, ERASURES_TOPIC } from '@orkult/contracts/erasures';
import { announce, inTransaction, type Repetition, readEvents, repeat } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';

const HOUR_MS = 60 * 60 * 1000;
/** Every service must have erased someone who left by then, as Orkut promised in 2008. */
const ERASED_WITHIN = '48 hours';
/** What a removed person left is kept this long, for the law, and then erased. */
const KEPT_FOR_THE_LAW = '6 months';
const TOLD_AT_ONCE = 100;

/**
 * Who leaves Orkult, from the goodbye to the last service that erased them: every service
 * answers "erased in X", and the staff are warned of the ones still missing after 48 hours.
 */
@Injectable()
export class Departures implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Departures.name);
  private reading?: Repetition;
  private checking?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('accounts', [
      {
        topic: ERASURES_TOPIC,
        decode: PersonErased.decode,
        handle: ({ userId, service }: PersonErased) => this.erased(userId, service),
      },
    ]);
    this.checking = repeat(Departures.name, HOUR_MS, () => this.check());
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.reading?.stop(), this.checking?.stop()]);
  }

  /** The account goes now, and the others are told now. */
  async leave(
    userId: string,
    email: string,
    passwordHash: string,
  ): Promise<'erased' | LogInDenial> {
    return inTransaction(this.pool, async (transaction) => {
      // An old sign-up link would bring the account back. Links come before the account here and
      // in the confirmation, so the two wait for each other instead of crossing.
      await transaction.query('DELETE FROM sign_ups WHERE email = $1', [email]);
      const { rowCount } = await transaction.query(
        'DELETE FROM users WHERE id = $1 AND password_hash = $2 AND removed_at IS NULL',
        [userId, passwordHash],
      );
      if (!rowCount) {
        // Another request erased it, the password has just changed, or the staff removed it.
        const left = await transaction.query<{ removed: boolean }>(
          'SELECT removed_at IS NOT NULL AS removed FROM users WHERE id = $1',
          [userId],
        );
        const account = left.rows[0];
        if (!account) return 'erased';
        return account.removed
          ? LogInDenial.LOG_IN_DENIAL_REMOVED
          : LogInDenial.LOG_IN_DENIAL_WRONG_EMAIL_OR_PASSWORD;
      }
      await transaction.query(
        'INSERT INTO departures (user_id, erase_at, told) VALUES ($1, now(), true)',
        [userId],
      );
      await tellToErase(transaction, userId);
      return 'erased';
    });
  }

  /** The account stays, shown to nobody, and is erased six months from now. */
  async remove(transaction: PoolClient, userId: string): Promise<void> {
    await transaction.query(
      `INSERT INTO departures (user_id, erase_at, told) VALUES ($1, now() + $2::interval, false)`,
      [userId, KEPT_FOR_THE_LAW],
    );
  }

  /** One service has erased someone. The last answer ends the departure. */
  async erased(userId: string, service: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // A late copy of an answer, after the departure was done, finds nothing to add to.
      const { rowCount } = await transaction.query(
        `INSERT INTO erasures (user_id, service)
         SELECT user_id, $2 FROM departures WHERE user_id = $1 AND told FOR UPDATE
         ON CONFLICT DO NOTHING`,
        [userId, service],
      );
      if (!rowCount) return;
      await transaction.query(
        `DELETE FROM departures WHERE user_id = $1
           AND (SELECT count(*) FROM erasures WHERE user_id = $1 AND service = ANY($2)) = $3`,
        [userId, ERASING_SERVICES, ERASING_SERVICES.length],
      );
    });
  }

  /** Tells the services to erase who was removed six months ago, and warns of the late ones. */
  async check(): Promise<void> {
    let told: number;
    do {
      told = await inTransaction(this.pool, async (transaction) => {
        const { rows } = await transaction.query<{ userId: string }>(
          `SELECT user_id AS "userId" FROM departures
           WHERE NOT told AND erase_at <= now()
           ORDER BY erase_at LIMIT $1 FOR UPDATE SKIP LOCKED`,
          [TOLD_AT_ONCE],
        );
        for (const { userId } of rows) {
          await transaction.query('DELETE FROM users WHERE id = $1', [userId]);
          await transaction.query('UPDATE departures SET told = true WHERE user_id = $1', [userId]);
          await tellToErase(transaction, userId);
        }
        return rows.length;
      });
    } while (told === TOLD_AT_ONCE);

    const { rows: late } = await this.pool.query<{ userId: string; answered: string[] }>(
      `UPDATE departures SET overdue = true
       WHERE told AND NOT overdue AND erase_at <= now() - $1::interval
       RETURNING user_id AS "userId",
         ARRAY(SELECT service FROM erasures WHERE erasures.user_id = departures.user_id) AS answered`,
      [ERASED_WITHIN],
    );
    for (const { userId, answered } of late) {
      const missing = ERASING_SERVICES.filter((service) => !answered.includes(service));
      this.logger.error(
        `Account ${userId} left ${ERASED_WITHIN} ago and is not yet erased in: ${missing.join(', ')}`,
      );
    }
  }
}

async function tellToErase(transaction: PoolClient, userId: string): Promise<void> {
  await announce(transaction, {
    topic: 'accounts',
    key: userId,
    payload: AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
  });
}
