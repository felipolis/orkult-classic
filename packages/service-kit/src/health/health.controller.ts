import { Controller, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  type HealthCheckResponse,
  type HealthServer,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { Pool } from 'pg';

/** Says whether the service can work right now, which includes reaching its database. */
@Controller()
export class HealthController implements Pick<Calls<HealthServer>, 'check'> {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly pool: Pool) {}

  @GrpcMethod('Health', 'check')
  async check(): Promise<HealthCheckResponse> {
    try {
      await this.pool.query('SELECT 1');
      return { status: Status.SERVING };
    } catch (error) {
      this.logger.error(
        `Postgres did not answer: ${error instanceof Error ? error.message : error}`,
      );
      return { status: Status.NOT_SERVING };
    }
  }
}
