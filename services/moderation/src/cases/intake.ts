import { Injectable, Logger } from '@nestjs/common';
import { Action } from '@orkult/contracts/moderation';
import {
  ILLEGAL_REASONS,
  IMPERSONATION_WORKING_DAYS,
  MAX_REPORT_DETAILS_LENGTH,
  REASONS_OF,
  REPORTS_PER_DAY,
  type ReportableKind,
} from '@orkult/contracts/moderation-rules';
import { Reason, type Report } from '@orkult/contracts/reports';
import { inTransaction, lockPeople, Redis } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { linesWithout, withoutReporter } from '../lifecycle/without-person.js';
import { workingDaysAfter } from './working-days.js';

const DAY_S = 24 * 60 * 60;
const GONE: readonly Action[] = [Action.ACTION_REMOVE, Action.ACTION_REMOVE_ACCOUNT];

// The reports of the day are kept by the id of their event, so one read again is not counted
// twice. Adding and setting the end happen together: a count without an end would silence
// someone forever.
const COUNT = `
if redis.call('SADD', KEYS[1], ARGV[1]) == 1 and redis.call('SCARD', KEYS[1]) == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[2])
end
return redis.call('SCARD', KEYS[1])`;

/**
 * Turns each report into its case: a new one for a content never reported, one more reporter
 * for a case already open, and a case opened again when someone new reports what was decided.
 */
@Injectable()
export class Intake {
  private readonly logger = new Logger(Intake.name);

  constructor(
    private readonly pool: Pool,
    private readonly redis: Redis,
  ) {}

  async receive(report: Report, eventId: string, reportedAt: Date): Promise<void> {
    const { content: reported, reason, reporterId } = report;
    const reasons = reported && REASONS_OF[reported.kind as ReportableKind];
    if (!reported?.id || !reasons?.includes(reason)) {
      this.logger.error(`Skipped a report that no form could send: ${eventId}`);
      return;
    }
    const seen = await this.pool.query('SELECT FROM reports WHERE event_id = $1', [eventId]);
    if (seen.rowCount) return;
    if (reporterId && !(await this.withinTheDay(reporterId, eventId, reportedAt))) return;

    const evidence = report.evidence;
    const illegal = ILLEGAL_REASONS.includes(reason);
    await inTransaction(this.pool, async (transaction) => {
      // Someone erased while the report was on its way is not written again.
      const people = [reported.authorId, reporterId, report.genuineProfileId].filter(Boolean);
      await lockPeople(transaction, ...people);
      const erased = await erasedAmong(transaction, people);
      if (reported.authorId && erased.has(reported.authorId)) return;
      const gone = Boolean(reporterId) && erased.has(reporterId);
      const reporter = gone ? null : reporterId || null;
      const content = gone ? withoutReporter(reported, reporterId, eventId) : reported;
      const lines = evidence?.lines ?? [];
      const genuine =
        report.genuineProfileId && !erased.has(report.genuineProfileId)
          ? report.genuineProfileId
          : null;
      const copy = [
        content.authorId || null,
        content.placeId,
        evidence?.title ?? '',
        evidence?.text ?? '',
        evidence?.image.length ? Buffer.from(evidence.image) : null,
        JSON.stringify(gone ? linesWithout(lines, reporterId) : lines),
      ];

      const { rows } = await transaction.query<{ id: string }>(
        `INSERT INTO cases (kind, content_id, author_id, place_id, evidence_title, evidence_text,
                            evidence_image, evidence_lines, opened_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (kind, content_id) DO UPDATE SET kind = excluded.kind
         RETURNING id`,
        [content.kind, content.id, ...copy, reportedAt],
      );
      const caseId = rows[0]?.id;
      // Reports of one case wait for each other here, so the counts add up.
      const { rows: cases } = await transaction.query<{ decision: Action | null }>(
        'SELECT decision FROM cases WHERE id = $1 FOR UPDATE',
        [caseId],
      );
      const added = await transaction.query(
        `INSERT INTO reports (case_id, event_id, reporter_id, reason, details,
                              genuine_profile_id, reported_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT DO NOTHING`,
        [
          caseId,
          eventId,
          reporter,
          reason,
          report.details.slice(0, MAX_REPORT_DETAILS_LENGTH),
          genuine,
          reportedAt,
        ],
      );
      const decision = cases[0]?.decision ?? null;
      // What was taken away cannot be decided again; the report stays with the case.
      if (!added.rowCount || (decision !== null && GONE.includes(decision))) return;

      const reopened = decision !== null;
      const due =
        reason === Reason.REASON_IMPERSONATION
          ? workingDaysAfter(reportedAt, IMPERSONATION_WORKING_DAYS)
          : null;
      // Opened again, the case is about the content as it is now: its copy, author and place.
      if (reopened) {
        await transaction.query(
          `UPDATE cases SET author_id = $2, place_id = $3, evidence_title = $4, evidence_text = $5,
                            evidence_image = $6, evidence_lines = $7
           WHERE id = $1`,
          [caseId, ...copy],
        );
      }
      await transaction.query(
        `UPDATE cases SET
           reporters = CASE WHEN $2 THEN 0 ELSE reporters END + CASE WHEN $3 THEN 1 ELSE 0 END,
           opened_at = CASE WHEN $2 THEN $6 ELSE least(opened_at, $6) END,
           decision = NULL, decided_at = NULL,
           taken_by = CASE WHEN $2 THEN NULL ELSE taken_by END,
           illegal = illegal OR $4,
           held = held OR $4,
           due_at = CASE WHEN $2 THEN $5 ELSE coalesce(due_at, $5) END
         WHERE id = $1`,
        [caseId, reopened, Boolean(reporter), illegal, due, reportedAt],
      );
    });
  }

  /** Reports past the limit of the day are thanked and not counted. Without Redis, all count. */
  private async withinTheDay(
    reporterId: string,
    eventId: string,
    reportedAt: Date,
  ): Promise<boolean> {
    const day = reportedAt.toISOString().slice(0, 10);
    try {
      const count = await this.redis.client.eval(COUNT, {
        keys: [`moderation:reports:${reporterId}:${day}`],
        arguments: [eventId, String(2 * DAY_S)],
      });
      return Number(count) <= REPORTS_PER_DAY;
    } catch (error) {
      this.logger.warn(`Reports counted without Redis: ${error}`);
      return true;
    }
  }
}

async function erasedAmong(transaction: PoolClient, userIds: string[]): Promise<Set<string>> {
  const { rows } = await transaction.query<{ userId: string }>(
    'SELECT user_id::text AS "userId" FROM erased_users WHERE user_id = ANY($1::bigint[])',
    [userIds],
  );
  return new Set(rows.map(({ userId }) => userId));
}
