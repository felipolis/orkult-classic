import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  languages,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '@orkult/contracts/account-rules';
import type {
  AccountsServer,
  ConfirmContactEmailRequest,
  ConfirmContactEmailResponse,
  ConfirmSignUpRequest,
  ConfirmSignUpResponse,
  DeleteAccountRequest,
  DeleteAccountResponse,
  GetAccountRequest,
  GetAccountResponse,
  GetSessionRequest,
  GetSessionResponse,
  GetStandingRequest,
  GetStandingResponse,
  KnowsEmailRequest,
  KnowsEmailResponse,
  LogInRequest,
  LogInResponse,
  LogOutRequest,
  LogOutResponse,
  OpenedSession,
  RemoveAccountRequest,
  RemoveAccountResponse,
  RequestContactEmailRequest,
  RequestContactEmailResponse,
  RequestPasswordResetRequest,
  RequestPasswordResetResponse,
  ResetPasswordRequest,
  ResetPasswordResponse,
  SetLanguageRequest,
  SetLanguageResponse,
  SetSafetyFilterRequest,
  SetSafetyFilterResponse,
  SignUpRequest,
  SignUpResponse,
  SuspendAccountRequest,
  SuspendAccountResponse,
} from '@orkult/contracts/accounts';
import { LogInDenial } from '@orkult/contracts/accounts';
import type { Calls } from '@orkult/contracts/calls';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { ContactService } from './contact/contact.service.js';
import { AccountService } from './lifecycle/account.service.js';
import { LogInService } from './log-in/log-in.service.js';
import { PasswordResetService } from './password/password-reset.service.js';
import { SessionsService } from './session/sessions.service.js';
import { SignUpService } from './sign-up/sign-up.service.js';
import { StandingService } from './standing/standing.service.js';

const email = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email());
const newPassword = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);
/** Any size that can be right. Long ones are refused before the slow hash. */
const typedPassword = z.string().max(MAX_PASSWORD_LENGTH);
const language = z.enum(languages);
const clientAddress = z.string();

const signUpRequest = z.object({ email, password: newPassword, language, clientAddress });
const confirmSignUpRequest = z.object({
  token: z.string(),
  password: typedPassword,
  clientAddress,
});
const logInRequest = z.object({
  email,
  password: typedPassword,
  remember: z.boolean(),
  clientAddress,
});
const requestPasswordResetRequest = z.object({ email, language, clientAddress });
const resetPasswordRequest = z.object({
  token: z.string(),
  password: newPassword,
  clientAddress,
});
const getAccountRequest = z.object({ userId: databaseId });
const setLanguageRequest = z.object({ userId: databaseId, language });
const deleteAccountRequest = z.object({
  userId: databaseId,
  password: typedPassword,
  clientAddress,
});
const setSafetyFilterRequest = z.object({ userId: databaseId, on: z.boolean() });
const requestContactEmailRequest = z.object({ userId: databaseId, email, clientAddress });
const knowsEmailRequest = z.object({ askerId: databaseId, userId: databaseId, email });
const confirmContactEmailRequest = z.object({ userId: databaseId, token: z.string() });
const suspendAccountRequest = z.object({ userId: databaseId, until: z.date() });
const someone = z.object({ userId: databaseId });

/** Receives the gRPC calls, refuses the malformed ones and hands the rest over. */
@Controller()
export class AccountsController implements Calls<AccountsServer> {
  constructor(
    private readonly signUps: SignUpService,
    private readonly logIns: LogInService,
    private readonly sessions: SessionsService,
    private readonly passwordResets: PasswordResetService,
    private readonly accounts: AccountService,
    private readonly standing: StandingService,
    private readonly contact: ContactService,
  ) {}

  @GrpcMethod('Accounts', 'signUp')
  async signUp(request: SignUpRequest): Promise<SignUpResponse> {
    const { email, password, language, clientAddress } = check(signUpRequest, request);
    await this.signUps.signUp(email, password, language, clientAddress);
    return {};
  }

  @GrpcMethod('Accounts', 'confirmSignUp')
  async confirmSignUp(request: ConfirmSignUpRequest): Promise<ConfirmSignUpResponse> {
    const { token, password, clientAddress } = check(confirmSignUpRequest, request);
    return {
      outcome: sessionOrDenial(await this.signUps.confirm(token, password, clientAddress)),
    };
  }

  @GrpcMethod('Accounts', 'logIn')
  async logIn(request: LogInRequest): Promise<LogInResponse> {
    const { remember, ...attempt } = check(logInRequest, request);
    const result = await this.logIns.logIn(attempt, remember);
    if (typeof result === 'object' && 'suspendedUntil' in result) {
      return {
        outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_SUSPENDED },
        suspendedUntil: result.suspendedUntil,
      };
    }
    return { outcome: sessionOrDenial(result) };
  }

  @GrpcMethod('Accounts', 'getSession')
  async getSession({ token }: GetSessionRequest): Promise<GetSessionResponse> {
    return { account: await this.sessions.whose(token) };
  }

  @GrpcMethod('Accounts', 'logOut')
  async logOut({ token }: LogOutRequest): Promise<LogOutResponse> {
    await this.sessions.close(token);
    return {};
  }

  @GrpcMethod('Accounts', 'requestPasswordReset')
  async requestPasswordReset(
    request: RequestPasswordResetRequest,
  ): Promise<RequestPasswordResetResponse> {
    const { email, language, clientAddress } = check(requestPasswordResetRequest, request);
    await this.passwordResets.request(email, language, clientAddress);
    return {};
  }

  @GrpcMethod('Accounts', 'resetPassword')
  async resetPassword(request: ResetPasswordRequest): Promise<ResetPasswordResponse> {
    const { token, password, clientAddress } = check(resetPasswordRequest, request);
    return { changed: await this.passwordResets.reset(token, password, clientAddress) };
  }

  @GrpcMethod('Accounts', 'getAccount')
  async getAccount(request: GetAccountRequest): Promise<GetAccountResponse> {
    const { userId } = check(getAccountRequest, request);
    return { account: await this.accounts.get(userId) };
  }

  @GrpcMethod('Accounts', 'setLanguage')
  async setLanguage(request: SetLanguageRequest): Promise<SetLanguageResponse> {
    const { userId, language } = check(setLanguageRequest, request);
    await this.accounts.setLanguage(userId, language);
    return {};
  }

  @GrpcMethod('Accounts', 'setSafetyFilter')
  async setSafetyFilter(request: SetSafetyFilterRequest): Promise<SetSafetyFilterResponse> {
    const { userId, on } = check(setSafetyFilterRequest, request);
    await this.accounts.setSafetyFilter(userId, on);
    return {};
  }

  @GrpcMethod('Accounts', 'requestContactEmail')
  async requestContactEmail(
    request: RequestContactEmailRequest,
  ): Promise<RequestContactEmailResponse> {
    const { userId, email, clientAddress } = check(requestContactEmailRequest, request);
    await this.contact.request(userId, email, clientAddress);
    return {};
  }

  @GrpcMethod('Accounts', 'confirmContactEmail')
  async confirmContactEmail(
    request: ConfirmContactEmailRequest,
  ): Promise<ConfirmContactEmailResponse> {
    const { userId, token } = check(confirmContactEmailRequest, request);
    return { changed: await this.contact.confirm(userId, token) };
  }

  @GrpcMethod('Accounts', 'knowsEmail')
  async knowsEmail(request: KnowsEmailRequest): Promise<KnowsEmailResponse> {
    const { askerId, userId, email } = check(knowsEmailRequest, request);
    return { answer: await this.contact.knows(askerId, userId, email) };
  }

  @GrpcMethod('Accounts', 'deleteAccount')
  async deleteAccount(request: DeleteAccountRequest): Promise<DeleteAccountResponse> {
    const { userId, password, clientAddress } = check(deleteAccountRequest, request);
    const result = await this.accounts.delete(userId, password, clientAddress);
    return {
      outcome:
        result === 'erased' ? { $case: 'erased', value: {} } : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Accounts', 'suspendAccount')
  async suspendAccount(request: SuspendAccountRequest): Promise<SuspendAccountResponse> {
    const { userId, until } = check(suspendAccountRequest, request);
    return { suspended: await this.standing.suspend(userId, until) };
  }

  @GrpcMethod('Accounts', 'removeAccount')
  async removeAccount(request: RemoveAccountRequest): Promise<RemoveAccountResponse> {
    const { userId } = check(someone, request);
    return { removed: await this.standing.remove(userId) };
  }

  @GrpcMethod('Accounts', 'getStanding')
  async getStanding(request: GetStandingRequest): Promise<GetStandingResponse> {
    const { userId } = check(someone, request);
    return this.standing.get(userId);
  }
}

function sessionOrDenial<Denial extends number>(result: OpenedSession | Denial) {
  return typeof result === 'object'
    ? { $case: 'session' as const, value: result }
    : { $case: 'denial' as const, value: result };
}
