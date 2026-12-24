import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { connectTo } from '@orkult/contracts/calls';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 2_000;

/** What Moderação asks Contas: to suspend an account, or to remove it. */
@Injectable()
export class AccountsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(AccountsClient.name);
  private readonly settings = readSettings({ ACCOUNTS_ADDRESS: z.string().min(1) });
  private readonly accounts = connectTo<AccountsServer>(
    AccountsService,
    this.settings.ACCOUNTS_ADDRESS,
    DEADLINE_MS,
  );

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
