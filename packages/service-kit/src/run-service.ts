import 'reflect-metadata';
import type { ServiceDefinition } from '@grpc/grpc-js';
import { type INestMicroservice, Module, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';
import { HealthService } from '@orkult/contracts/health';
import { grpcServerCredentials, trustOurAuthority } from '@orkult/identity';
import { z } from 'zod';
import { CallersGuard } from './grpc/callers.guard.js';
import { packageDefinitionOf, packagesOf } from './grpc/contracts.js';
import type { DatabaseModule } from './health/database-probe.js';
import { healthWatching } from './health/health.module.js';
import { PostgresModule } from './postgres/postgres.module.js';
import { readSettings } from './settings.js';

/** Holds the service's own module and the health check side by side. */
@Module({})
class ServiceRoot {}

/**
 * Starts a service: its own contracts over gRPC, for the callers it has, plus the health check
 * every service answers, which looks at every database the service keeps its data in.
 */
export async function runService(
  module: Type,
  contracts: ServiceDefinition[] = [],
  databases: DatabaseModule[] = [PostgresModule],
): Promise<INestMicroservice> {
  trustOurAuthority();
  const { GRPC_ADDRESS } = readSettings({ GRPC_ADDRESS: z.string().min(1) });
  const served = [...contracts, HealthService];

  const service = await NestFactory.createMicroservice<MicroserviceOptions>(
    { module: ServiceRoot, imports: [module, healthWatching(databases)] },
    {
      transport: Transport.GRPC,
      options: {
        url: GRPC_ADDRESS,
        credentials: grpcServerCredentials(),
        package: packagesOf(served),
        packageDefinition: packageDefinitionOf(served),
        gracefulShutdown: true,
      },
    },
  );
  service.useGlobalGuards(new CallersGuard());
  service.enableShutdownHooks();
  await service.listen();
  return service;
}
