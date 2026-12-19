import { Controller, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  type HealthCheckResponse,
  type HealthServer,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { DatabaseProbe } from './database-probe.js';

/** Says whether the service can work right now, which includes reaching its database. */
@Controller()
export class HealthController implements Pick<Calls<HealthServer>, 'check'> {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly database: DatabaseProbe) {}

  @GrpcMethod('Health', 'check')
  async check(): Promise<HealthCheckResponse> {
    try {
      await this.database.ping();
      return { status: Status.SERVING };
    } catch (error) {
      this.logger.error(
        `${this.database.name} did not answer: ${error instanceof Error ? error.message : error}`,
      );
      return { status: Status.NOT_SERVING };
    }
  }
}
