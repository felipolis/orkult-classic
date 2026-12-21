import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { connectTo } from '@orkult/contracts/calls';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 2_000;

/** What Moderação asks Contas: who is of the staff, and what happens to an account. */
@Injectable()
export class AccountsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(AccountsClient.name);
  private readonly settings = readSettings({ ACCOUNTS_ADDRESS: z.string().min(1) });
  private readonly accounts = connectTo<AccountsServer>(
    AccountsService,
    this.settings.ACCOUNTS_ADDRESS,
    DEADLINE_MS,
  );

  /** Asked on every call of the panel: a page that was let in once is not trusted again. */
  async mustBeStaff(userId: string): Promise<void> {
    const { account } = await this.ask(() => this.accounts.calls.getAccount({ userId }));
    if (!account?.staff) {
      throw new RpcException({ code: status.PERMISSION_DENIED, message: 'Only for the staff' });
    }
  }

  /** False when the account is gone, or removed. */
  async suspend(userId: string, until: Date): Promise<boolean> {
    return (await this.ask(() => this.accounts.calls.suspendAccount({ userId, until }))).suspended;
  }

  /** False when the account is gone. */
  async remove(userId: string): Promise<boolean> {
    return (await this.ask(() => this.accounts.calls.removeAccount({ userId }))).removed;
  }

  /** Without an answer nothing is decided: the panel tries again. */
  private async ask<Answer>(call: () => Promise<Answer>): Promise<Answer> {
    try {
      return await call();
    } catch (error) {
      this.logger.warn(`Contas did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Contas did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.accounts.close();
  }
}
