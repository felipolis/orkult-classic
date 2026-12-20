import { Controller, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  type HealthCheckResponse,
  type HealthServer,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { DatabaseProbes } from './database-probe.js';

/** Says whether the service can work right now, which includes reaching each of its databases. */
@Controller()
export class HealthController implements Pick<Calls<HealthServer>, 'check'> {
  private readonly logger = new Logger(HealthController.name);

  private readonly databases;

  constructor(probes: DatabaseProbes) {
    this.databases = probes.all;
  }

  @GrpcMethod('Health', 'check')
  async check(): Promise<HealthCheckResponse> {
    const answers = await Promise.allSettled(this.databases.map((database) => database.ping()));
    const failed = answers.flatMap((answer, index) =>
      answer.status === 'rejected'
        ? [{ database: this.databases[index], error: answer.reason }]
        : [],
    );
    for (const { database, error } of failed) {
      this.logger.error(
        `${database?.name} did not answer: ${error instanceof Error ? error.message : error}`,
      );
    }
    return { status: failed.length === 0 ? Status.SERVING : Status.NOT_SERVING };
  }
}
