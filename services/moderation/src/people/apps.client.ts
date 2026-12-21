import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  type AppsServer,
  AppsService,
  type PendingApp,
  type ReviewAppRequest,
  type ReviewOutcome,
} from '@orkult/contracts/apps';
import { connectTo } from '@orkult/contracts/calls';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 5_000;

/** What Moderação asks Apps for the staff: the apps waiting, and what was decided of them. */
@Injectable()
export class AppsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(AppsClient.name);
  private readonly settings = readSettings({ APPS_ADDRESS: z.string().min(1) });
  private readonly apps = connectTo<AppsServer>(
    AppsService,
    this.settings.APPS_ADDRESS,
    DEADLINE_MS,
  );

  async pending(): Promise<PendingApp[]> {
    return (await this.ask(() => this.apps.calls.pendingApps({}))).apps;
  }

  async review(review: ReviewAppRequest): Promise<ReviewOutcome> {
    return (await this.ask(() => this.apps.calls.reviewApp(review))).outcome;
  }

  /** Without an answer nothing is decided: the panel tries again. */
  private async ask<Answer>(call: () => Promise<Answer>): Promise<Answer> {
    try {
      return await call();
    } catch (error) {
      this.logger.warn(`Apps did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Apps did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.apps.close();
  }
}
