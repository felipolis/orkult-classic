import { Injectable } from '@nestjs/common';
import type { ListRecordResponse, RecordEntry, RecordStep } from '@orkult/contracts/staff';
import { Pool, type PoolClient } from 'pg';

const PAGE = 50;

export type Step = {
  step: RecordStep;
  /** Absent when a command on the server did it. */
  staffId?: string;
  aboutId?: string;
  clientAddress?: string;
};

/** Written in the transaction of what it tells, so one never happens without the other. */
export async function record(transaction: PoolClient, entry: Step): Promise<void> {
  await transaction.query(
    'INSERT INTO record (step, staff_id, about_id, client_address) VALUES ($1, $2, $3, $4)',
    [entry.step, entry.staffId ?? null, entry.aboutId ?? null, entry.clientAddress ?? ''],
  );
}

/** Who came in, was invited and was removed. */
@Injectable()
export class RecordService {
  constructor(private readonly pool: Pool) {}

  /** Newest first, a page at a time. */
  async list(after: string): Promise<ListRecordResponse> {
    const { rows } = await this.pool.query<RecordEntry & { id: string }>(
      `SELECT id, step, coalesce(staff_id::text, '') AS "staffId",
              coalesce(about_id::text, '') AS "aboutId", client_address AS "clientAddress",
              done_at AS "doneAt"
       FROM record WHERE ($1::bigint IS NULL OR id < $1) ORDER BY id DESC LIMIT $2`,
      [after || null, PAGE + 1],
    );
    const page = rows.slice(0, PAGE);
    return {
      entries: page.map(({ id: _, ...entry }) => entry),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? '') : '',
    };
  }
}
