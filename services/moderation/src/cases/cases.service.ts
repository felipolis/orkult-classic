import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  type CaseSummary,
  type GetCaseResponse,
  Queue,
  type ReportEntry,
} from '@orkult/contracts/moderation';
import { REPORTS_SHOWN } from '@orkult/contracts/moderation-rules';
import type { ConversationLine } from '@orkult/contracts/reports';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { Audit } from '../audit/audit.js';
import { uninvolved } from './uninvolved.js';

const PAGE = 30;

type Row = {
  id: string;
  kind: number;
  contentId: string;
  authorId: string | null;
  placeId: string;
  reason: number;
  reporters: number;
  illegal: boolean;
  dueAt: Date | null;
  takenBy: string | null;
  openedAt: Date;
  decision: number | null;
  decidedAt: Date | null;
  held: boolean;
};

const SUMMARY = `SELECT c.id::text AS id, kind, content_id AS "contentId", author_id::text AS "authorId",
  place_id AS "placeId", reporters, illegal, due_at AS "dueAt", taken_by::text AS "takenBy",
  opened_at AS "openedAt", decision, decided_at AS "decidedAt", held,
  coalesce((SELECT reason FROM reports r WHERE r.case_id = c.id AND r.reported_at >= c.opened_at
            GROUP BY reason ORDER BY count(*) DESC, min(reported_at) LIMIT 1), 0) AS reason
  FROM cases c`;

/**
 * How each queue is ordered, and where a page starts: after the last case of the page before,
 * by its place in the order. The open queue goes by urgency: illegal first, then the most
 * reported, then the oldest.
 */
const ORDERS = {
  open: {
    order: '(NOT illegal), -reporters, opened_at, id',
    key: 'json_build_array(illegal::text, reporters::text, opened_at::text, id::text)',
    after:
      '((NOT illegal), -reporters, opened_at, id) > (NOT $1::boolean, -$2::int, $3::timestamptz, $4::bigint)',
    keyLength: 4,
  },
  closed: {
    order: 'decided_at DESC, id DESC',
    key: 'json_build_array(decided_at::text, id::text)',
    after: '(decided_at, id) < ($1::timestamptz, $2::bigint)',
    keyLength: 2,
  },
};

/** The queues of the panel, and who holds each case. */
@Injectable()
export class CasesService {
  constructor(
    private readonly pool: Pool,
    private readonly audit: Audit,
  ) {}

  /**
   * A page of a queue. The next page starts after the last case of this one, by its place in
   * the order, so cases that move in the meantime are neither skipped twice nor lost.
   */
  async list(
    staffId: string,
    queue: Queue,
    after: string,
  ): Promise<{ cases: CaseSummary[]; next: string }> {
    const closed = queue === Queue.QUEUE_CLOSED;
    const { order, key, after: afterKey, keyLength } = closed ? ORDERS.closed : ORDERS.open;
    const values: unknown[] = after ? keyOf(after, keyLength) : [];
    const where = [closed ? 'decision IS NOT NULL' : 'decision IS NULL'];
    if (after) where.push(afterKey);
    // The cases about whoever looks are for the others.
    where.push(`author_id IS DISTINCT FROM $${values.push(staffId)}`);
    if (queue === Queue.QUEUE_MINE) where.push(`taken_by = $${values.push(staffId)}`);
    const { rows } = await this.pool.query<Row & { cursor: string }>(
      `${SUMMARY.replace('SELECT', `SELECT ${key}::text AS cursor,`)}
       WHERE ${where.join(' AND ')}
       ORDER BY ${order} LIMIT $${values.push(PAGE + 1)}`,
      values,
    );
    const page = rows.slice(0, PAGE);
    return {
      cases: page.map(summaryOf),
      next: rows.length > PAGE ? (page.at(-1)?.cursor ?? '') : '',
    };
  }

  /**
   * The case as the staff sees it, written down as looked at. Not one about themself: it says
   * who reported them.
   */
  async get(staffId: string, caseId: string): Promise<GetCaseResponse> {
    const { rows } = await this.pool.query<
      Row & { title: string; text: string; image: Buffer | null; lines: ConversationLine[] }
    >(
      `${SUMMARY.replace('SELECT', 'SELECT evidence_title AS title, evidence_text AS text, evidence_image AS image, evidence_lines AS lines,')}
       WHERE c.id = $1 AND author_id IS DISTINCT FROM $2`,
      [caseId, staffId],
    );
    const found = rows[0];
    if (!found) return { evidence: undefined, reports: [], history: [] };
    await this.audit.write(this.pool, { staffId, what: 'looked', caseId });
    const { rows: reports } = await this.pool.query<ReportEntry>(
      `SELECT * FROM (
         SELECT coalesce(reporter_id::text, '') AS "reporterId", reason, details,
                coalesce(genuine_profile_id::text, '') AS "genuineProfileId",
                reported_at AS "reportedAt"
         FROM reports WHERE case_id = $1 ORDER BY reported_at DESC LIMIT $2
       ) AS newest ORDER BY "reportedAt"`,
      [caseId, REPORTS_SHOWN],
    );
    return {
      summary: summaryOf(found),
      evidence: {
        title: found.title,
        text: found.text,
        image: found.image ?? Buffer.alloc(0),
        lines: found.lines.map((line) => ({ ...line, saidAt: new Date(line.saidAt ?? 0) })),
      },
      reports,
      history: await this.audit.ofCase(caseId),
    };
  }

  /** The first to take it holds it; the others are told who. Never their own case. */
  async take(staffId: string, caseId: string): Promise<string> {
    return inTransaction(this.pool, async (transaction) => {
      const taken = await transaction.query(
        `UPDATE cases SET taken_by = $2
         WHERE id = $1 AND decision IS NULL AND taken_by IS NULL AND ${uninvolved('$2')}`,
        [caseId, staffId],
      );
      if (taken.rowCount) await this.audit.write(transaction, { staffId, what: 'took', caseId });
      const { rows } = await transaction.query<{ takenBy: string | null }>(
        'SELECT taken_by::text AS "takenBy" FROM cases WHERE id = $1',
        [caseId],
      );
      return rows[0]?.takenBy ?? '';
    });
  }

  async release(staffId: string, caseId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const released = await transaction.query(
        'UPDATE cases SET taken_by = NULL WHERE id = $1 AND taken_by = $2',
        [caseId, staffId],
      );
      if (released.rowCount) {
        await this.audit.write(transaction, { staffId, what: 'released', caseId });
      }
    });
  }

  async hold(staffId: string, caseId: string, held: boolean): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const changed = await transaction.query(
        `UPDATE cases SET held = $3 WHERE id = $1 AND held <> $3 AND ${uninvolved('$2')}`,
        [caseId, staffId, held],
      );
      if (changed.rowCount) {
        await this.audit.write(transaction, { staffId, what: held ? 'held' : 'let go', caseId });
      }
    });
  }
}

/** The place in the order a page ends at, as the last page gave it. */
function keyOf(after: string, length: number): string[] {
  let key: unknown;
  try {
    key = JSON.parse(after);
  } catch {
    key = undefined;
  }
  if (
    !Array.isArray(key) ||
    key.length !== length ||
    !key.every((part) => typeof part === 'string')
  ) {
    throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Not a page of this queue' });
  }
  return key;
}

function summaryOf(row: Row): CaseSummary {
  return {
    caseId: row.id,
    content: {
      kind: row.kind,
      id: row.contentId,
      authorId: row.authorId ?? '',
      placeId: row.placeId,
    },
    reason: row.reason,
    reporters: row.reporters,
    illegal: row.illegal,
    dueAt: row.dueAt ?? undefined,
    takenBy: row.takenBy ?? '',
    openedAt: row.openedAt,
    decision: row.decision ?? 0,
    held: row.held,
  };
}
