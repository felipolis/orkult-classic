import { Injectable } from '@nestjs/common';
import type { AuditEntry } from '@orkult/contracts/moderation';
import { Pool, type PoolClient } from 'pg';

const PAGE = 50;

/** The record of what the staff did and looked at. Only written to, never changed. */
@Injectable()
export class Audit {
  constructor(private readonly pool: Pool) {}

  async write(
    transaction: PoolClient | Pool,
    entry: { staffId: string; what: string; caseId?: string; note?: string },
  ): Promise<void> {
    await transaction.query(
      'INSERT INTO audit (staff_id, what, case_id, note) VALUES ($1, $2, $3, $4)',
      [entry.staffId, entry.what, entry.caseId ?? null, entry.note ?? ''],
    );
  }

  /**
   * A step done in another service, as its event tells it, outside any case: an app the staff
   * reviewed in Apps. Once, however often the event is read, at the time it was done.
   */
  async fromEvent(
    eventId: string,
    at: Date,
    entry: { staffId: string; what: string; note: string },
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO audit (staff_id, what, note, done_at, event_id) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (event_id) DO NOTHING`,
      [entry.staffId, entry.what, entry.note, at, eventId],
    );
  }

  async ofCase(caseId: string): Promise<AuditEntry[]> {
    const { rows } = await this.pool.query<AuditEntry>(
      `${SELECT_ENTRY} WHERE case_id = $1 ORDER BY id`,
      [caseId],
    );
    return rows;
  }

  /** Newest first, a page at a time. */
  async list(after: string): Promise<{ entries: AuditEntry[]; next: string }> {
    const { rows } = await this.pool.query<AuditEntry & { id: string }>(
      `${SELECT_ENTRY.replace('SELECT', 'SELECT id,')}
       WHERE ($1::bigint IS NULL OR id < $1) ORDER BY id DESC LIMIT $2`,
      [after || null, PAGE + 1],
    );
    const page = rows.slice(0, PAGE);
    return {
      entries: page.map(({ id: _, ...entry }) => entry),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? '') : '',
    };
  }
}

const SELECT_ENTRY = `SELECT staff_id::text AS "staffId", what, coalesce(case_id::text, '') AS "caseId",
  note, done_at AS "doneAt" FROM audit`;
