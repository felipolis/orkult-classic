import { status } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import {
  languages,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '@orkult/contracts/account-rules';
import type {
  AccountsServer,
  ConfirmSignUpRequest,
  ConfirmSignUpResponse,
  DeleteAccountRequest,
  DeleteAccountResponse,
  GetSessionRequest,
  GetSessionResponse,
  LogInRequest,
  LogInResponse,
  LogOutRequest,
  LogOutResponse,
  OpenedSession,
  RequestPasswordResetRequest,
  RequestPasswordResetResponse,
  ResetPasswordRequest,
  ResetPasswordResponse,
  SetLanguageRequest,
  SetLanguageResponse,
  SignUpRequest,
  SignUpResponse,
} from '@orkult/contracts/accounts';
import type { Calls } from '@orkult/contracts/calls';
import { z } from 'zod';
import { AccountService } from './lifecycle/account.service.js';
import { LogInService } from './log-in/log-in.service.js';
import { PasswordResetService } from './password/password-reset.service.js';
import { SessionsService } from './session/sessions.service.js';
import { SignUpService } from './sign-up/sign-up.service.js';

const email = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email());
const newPassword = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);
/** Any size that can be right. Long ones are refused before the slow hash. */
const typedPassword = z.string().max(MAX_PASSWORD_LENGTH);
const language = z.enum(languages);
const userId = z.string().regex(/^\d{1,19}$/);
const clientAddress = z.string();

const signUpRequest = z.object({ email, password: newPassword, language, clientAddress });
const confirmSignUpRequest = z.object({ token: z.string(), password: typedPassword });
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
const setLanguageRequest = z.object({ userId, language });
const deleteAccountRequest = z.object({ userId, password: typedPassword, clientAddress });

/** Receives the gRPC calls, refuses the malformed ones and hands the rest over. */
@Controller()
export class AccountsController implements Calls<AccountsServer> {
  constructor(
    private readonly signUps: SignUpService,
    private readonly logIns: LogInService,
    private readonly sessions: SessionsService,
    private readonly passwordResets: PasswordResetService,
    private readonly accounts: AccountService,
  ) {}

  @GrpcMethod('Accounts', 'signUp')
  async signUp(request: SignUpRequest): Promise<SignUpResponse> {
    const { email, password, language, clientAddress } = check(signUpRequest, request);
    await this.signUps.signUp(email, password, language, clientAddress);
    return {};
  }

  @GrpcMethod('Accounts', 'confirmSignUp')
  async confirmSignUp(request: ConfirmSignUpRequest): Promise<ConfirmSignUpResponse> {
    const { token, password } = check(confirmSignUpRequest, request);
    return { outcome: sessionOrDenial(await this.signUps.confirm(token, password)) };
  }

  @GrpcMethod('Accounts', 'logIn')
  async logIn(request: LogInRequest): Promise<LogInResponse> {
    const { remember, ...attempt } = check(logInRequest, request);
    const result = await this.logIns.logIn(attempt, remember);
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

  @GrpcMethod('Accounts', 'setLanguage')
  async setLanguage(request: SetLanguageRequest): Promise<SetLanguageResponse> {
    const { userId, language } = check(setLanguageRequest, request);
    await this.accounts.setLanguage(userId, language);
    return {};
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
}

function sessionOrDenial<Denial extends number>(result: OpenedSession | Denial) {
  return typeof result === 'object'
    ? { $case: 'session' as const, value: result }
    : { $case: 'denial' as const, value: result };
}

function check<Schema extends z.ZodType>(schema: Schema, request: unknown): z.infer<Schema> {
  const result = schema.safeParse(request);
  if (result.success) return result.data;
  // Only the names of the fields: the values may be someone's password.
  const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Invalid: ${fields}` });
}
