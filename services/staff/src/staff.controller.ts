import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { MAX_EMAIL_LENGTH, MAX_PASSWORD_LENGTH } from '@orkult/contracts/account-rules';
import type { Calls } from '@orkult/contracts/calls';
import {
  type GetAccessRequest,
  type GetAccessResponse,
  type GetMemberRequest,
  type GetMemberResponse,
  type GetNamesRequest,
  type GetNamesResponse,
  type GetSessionRequest,
  type GetSessionResponse,
  type InviteRequest,
  type InviteResponse,
  type ListMembersRequest,
  type ListMembersResponse,
  type ListRecordRequest,
  type ListRecordResponse,
  type LogInRequest,
  type LogInResponse,
  type LogOutRequest,
  type LogOutResponse,
  type OpenedSession,
  type RemoveMemberRequest,
  type RemoveMemberResponse,
  type RenewAccessRequest,
  type RenewAccessResponse,
  Role,
  type StaffServer,
  type TakeAccessRequest,
  type TakeAccessResponse,
} from '@orkult/contracts/staff';
import { MAX_STAFF_NAME_LENGTH, MIN_STAFF_PASSWORD_LENGTH } from '@orkult/contracts/staff-rules';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { AccessService } from './access/access.service.js';
import { LogInService } from './log-in/log-in.service.js';
import { MembersService } from './members/members.service.js';
import { RecordService } from './record/record.service.js';
import { SessionsService } from './sessions/sessions.service.js';

const MAX_NAMES = 500;

const email = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email());
/** Any size that can be right. Long ones are refused before the slow hash. */
const typedPassword = z.string().max(MAX_PASSWORD_LENGTH);
/** The apps show it in two halves, and some copy the space between them. */
const code = z
  .string()
  .max(20)
  .transform((typed) => typed.replaceAll(/\s/g, ''));
const clientAddress = z.string().max(100);
const staffId = z.uuid();
const memberId = z.uuid();
const logInRequest = z.object({ email, password: typedPassword, code, clientAddress });
const takeAccessRequest = z.object({
  token: z.string(),
  // One line of it: the name goes in the subject of e-mails.
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_STAFF_NAME_LENGTH)
    .regex(/^\P{C}+$/u),
  password: z.string().min(MIN_STAFF_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  code,
  clientAddress,
});
const getMemberRequest = z.object({ memberId });
const getNamesRequest = z.object({ memberIds: z.array(memberId).max(MAX_NAMES) });
const staffOnly = z.object({ staffId });
const inviteRequest = z.object({
  staffId,
  email,
  role: z.union([z.literal(Role.ROLE_MODERATOR), z.literal(Role.ROLE_ADMINISTRATOR)]),
  clientAddress,
});
const aboutSomeone = z.object({ staffId, memberId, clientAddress });
const listRecordRequest = z.object({ staffId, after: z.union([z.literal(''), databaseId]) });

/** Receives the gRPC calls, refuses the malformed ones and hands the rest over. */
@Controller()
export class StaffController implements Calls<StaffServer> {
  constructor(
    private readonly logIns: LogInService,
    private readonly sessions: SessionsService,
    private readonly access: AccessService,
    private readonly members: MembersService,
    private readonly record: RecordService,
  ) {}

  @GrpcMethod('Staff', 'logIn')
  async logIn(request: LogInRequest): Promise<LogInResponse> {
    return { outcome: sessionOrDenial(await this.logIns.logIn(check(logInRequest, request))) };
  }

  @GrpcMethod('Staff', 'getSession')
  async getSession({ token }: GetSessionRequest): Promise<GetSessionResponse> {
    return { member: await this.sessions.whose(token) };
  }

  @GrpcMethod('Staff', 'logOut')
  async logOut({ token, clientAddress }: LogOutRequest): Promise<LogOutResponse> {
    await this.sessions.close(token, clientAddress);
    return {};
  }

  @GrpcMethod('Staff', 'getAccess')
  async getAccess({ token }: GetAccessRequest): Promise<GetAccessResponse> {
    return { access: await this.access.get(token) };
  }

  @GrpcMethod('Staff', 'takeAccess')
  async takeAccess(request: TakeAccessRequest): Promise<TakeAccessResponse> {
    return { outcome: sessionOrDenial(await this.access.take(check(takeAccessRequest, request))) };
  }

  @GrpcMethod('Staff', 'getMember')
  async getMember(request: GetMemberRequest): Promise<GetMemberResponse> {
    return { member: await this.members.get(check(getMemberRequest, request).memberId) };
  }

  @GrpcMethod('Staff', 'getNames')
  async getNames(request: GetNamesRequest): Promise<GetNamesResponse> {
    return { names: await this.members.names(check(getNamesRequest, request).memberIds) };
  }

  @GrpcMethod('Staff', 'listMembers')
  async listMembers(request: ListMembersRequest): Promise<ListMembersResponse> {
    await this.members.mustManage(check(staffOnly, request).staffId);
    return { members: await this.members.list() };
  }

  @GrpcMethod('Staff', 'invite')
  async invite(request: InviteRequest): Promise<InviteResponse> {
    const { staffId, email, role, clientAddress } = check(inviteRequest, request);
    return { invited: await this.members.invite(staffId, email, role, clientAddress) };
  }

  @GrpcMethod('Staff', 'renewAccess')
  async renewAccess(request: RenewAccessRequest): Promise<RenewAccessResponse> {
    return { renewed: await this.members.renew(check(aboutSomeone, request)) };
  }

  @GrpcMethod('Staff', 'removeMember')
  async removeMember(request: RemoveMemberRequest): Promise<RemoveMemberResponse> {
    return { removed: await this.members.remove(check(aboutSomeone, request)) };
  }

  @GrpcMethod('Staff', 'listRecord')
  async listRecord(request: ListRecordRequest): Promise<ListRecordResponse> {
    const { staffId, after } = check(listRecordRequest, request);
    await this.members.mustManage(staffId);
    return this.record.list(after);
  }
}

function sessionOrDenial<Denial extends number>(result: OpenedSession | Denial) {
  return typeof result === 'object'
    ? { $case: 'session' as const, value: result }
    : { $case: 'denial' as const, value: result };
}
