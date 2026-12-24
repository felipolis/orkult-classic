import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  Action,
  type DecideRequest,
  type DecideResponse,
  type GetCaseRequest,
  type GetCaseResponse,
  type HoldCaseRequest,
  type HoldCaseResponse,
  type ListAuditRequest,
  type ListAuditResponse,
  type ListCasesRequest,
  type ListCasesResponse,
  type ListPendingAppsRequest,
  type ListPendingAppsResponse,
  type ModerationServer,
  Queue,
  type ReleaseCaseRequest,
  type ReleaseCaseResponse,
  type ReviewAppRequest,
  type ReviewAppResponse,
  type TakeCaseRequest,
  type TakeCaseResponse,
} from '@orkult/contracts/moderation';
import { manages } from '@orkult/contracts/staff-roles';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { Audit } from './audit/audit.js';
import { CasesService } from './cases/cases.service.js';
import { AppsClient } from './clients/apps.client.js';
import { StaffClient } from './clients/staff.client.js';
import { DecisionsService } from './decisions/decisions.service.js';

const MAX_NOTE_LENGTH = 1000;
const LONGEST_SUSPENSION_MS = 5 * 365 * 24 * 60 * 60 * 1000;

const staffId = z.uuid();
const caseId = databaseId;
const page = z.string().max(500);
const oneCase = z.object({ staffId, caseId });
const listCasesRequest = z.object({
  staffId,
  queue: z.enum(Queue).refine((queue) => queue > 0 && queue !== Queue.UNRECOGNIZED),
  after: page,
});
const decideRequest = z
  .object({
    staffId,
    caseId,
    action: z.union([
      z.literal(Action.ACTION_REMOVE),
      z.literal(Action.ACTION_MARK_UNSAFE),
      z.literal(Action.ACTION_MARK_SAFE),
      z.literal(Action.ACTION_SUSPEND),
      z.literal(Action.ACTION_REMOVE_ACCOUNT),
      z.literal(Action.ACTION_DISMISS),
    ]),
    suspendUntil: z.date().optional(),
    note: z.string().trim().max(MAX_NOTE_LENGTH),
  })
  .refine(
    ({ action, suspendUntil }) =>
      action !== Action.ACTION_SUSPEND ||
      (suspendUntil !== undefined &&
        suspendUntil.getTime() > Date.now() &&
        suspendUntil.getTime() < Date.now() + LONGEST_SUSPENSION_MS),
    'A suspension needs a day to come, within five years',
  );
const staffOnly = z.object({ staffId });
const holdCaseRequest = z.object({ staffId, caseId, held: z.boolean() });
const listAuditRequest = z.object({ staffId, after: z.union([z.literal(''), databaseId]) });
const reviewAppRequest = z
  .object({
    staffId,
    appId: z.uuid(),
    approved: z.boolean(),
    refusal: z.string().trim().max(MAX_NOTE_LENGTH),
    sentAt: z.number().int().positive(),
  })
  .refine(({ approved, refusal }) => approved || refusal, 'A refusal says why');

/** The panel's calls. Each one first makes sure the caller really is one of the staff. */
@Controller()
export class ModerationController implements Calls<ModerationServer> {
  constructor(
    private readonly staff: StaffClient,
    private readonly cases: CasesService,
    private readonly decisions: DecisionsService,
    private readonly audit: Audit,
    private readonly apps: AppsClient,
  ) {}

  @GrpcMethod('Moderation', 'listCases')
  async listCases(request: ListCasesRequest): Promise<ListCasesResponse> {
    const { staffId, queue, after } = check(listCasesRequest, request);
    await this.staff.mustBeStaff(staffId);
    return this.cases.list(staffId, queue, after);
  }

  @GrpcMethod('Moderation', 'getCase')
  async getCase(request: GetCaseRequest): Promise<GetCaseResponse> {
    const { staffId, caseId } = check(oneCase, request);
    await this.staff.mustBeStaff(staffId);
    return this.cases.get(staffId, caseId);
  }

  @GrpcMethod('Moderation', 'takeCase')
  async takeCase(request: TakeCaseRequest): Promise<TakeCaseResponse> {
    const { staffId, caseId } = check(oneCase, request);
    await this.staff.mustBeStaff(staffId);
    return { takenBy: await this.cases.take(staffId, caseId) };
  }

  @GrpcMethod('Moderation', 'releaseCase')
  async releaseCase(request: ReleaseCaseRequest): Promise<ReleaseCaseResponse> {
    const { staffId, caseId } = check(oneCase, request);
    const member = await this.staff.mustBeStaff(staffId);
    await this.cases.release(staffId, caseId, manages(member));
    return {};
  }

  @GrpcMethod('Moderation', 'decide')
  async decide(request: DecideRequest): Promise<DecideResponse> {
    const decision = check(decideRequest, request);
    await this.staff.mustBeStaff(decision.staffId);
    return { denial: await this.decisions.decide(decision) };
  }

  @GrpcMethod('Moderation', 'holdCase')
  async holdCase(request: HoldCaseRequest): Promise<HoldCaseResponse> {
    const { staffId, caseId, held } = check(holdCaseRequest, request);
    await this.staff.mustBeStaff(staffId);
    await this.cases.hold(staffId, caseId, held);
    return {};
  }

  @GrpcMethod('Moderation', 'listAudit')
  async listAudit(request: ListAuditRequest): Promise<ListAuditResponse> {
    const { staffId, after } = check(listAuditRequest, request);
    await this.staff.mustManage(staffId);
    return this.audit.list(after);
  }

  @GrpcMethod('Moderation', 'listPendingApps')
  async listPendingApps(request: ListPendingAppsRequest): Promise<ListPendingAppsResponse> {
    const { staffId } = check(staffOnly, request);
    await this.staff.mustBeStaff(staffId);
    return { apps: await this.apps.pending() };
  }

  /**
   * Apps decides on the card the staff saw, and tells it in the same transaction: the record
   * is written from that event, so it holds every decision, and only decisions that happened.
   */
  @GrpcMethod('Moderation', 'reviewApp')
  async reviewApp(request: ReviewAppRequest): Promise<ReviewAppResponse> {
    const { staffId, appId, approved, refusal, sentAt } = check(reviewAppRequest, request);
    await this.staff.mustBeStaff(staffId);
    const outcome = await this.apps.review({
      staffId,
      appId,
      approved,
      refusal: approved ? '' : refusal,
      sentAt,
    });
    return { outcome };
  }
}
