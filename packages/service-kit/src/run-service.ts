import 'reflect-metadata';
import type { ServiceDefinition } from '@grpc/grpc-js';
import type { INestMicroservice, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';
import { HealthService } from '@orkult/contracts/health';
import { z } from 'zod';
import { packageDefinitionOf, packagesOf } from './grpc/contracts.js';
import { HealthModule } from './health/health.module.js';
import { readSettings } from './settings.js';

/** Starts a service: its own contracts over gRPC, plus the health check every service answers. */
export async function runService(
  module: Type,
  contracts: ServiceDefinition[] = [],
): Promise<INestMicroservice> {
  const { GRPC_ADDRESS } = readSettings({ GRPC_ADDRESS: z.string().min(1) });
  const served = [...contracts, HealthService];

  const service = await NestFactory.createMicroservice<MicroserviceOptions>(
    { module: HealthModule, imports: [module] },
    {
      transport: Transport.GRPC,
      options: {
        url: GRPC_ADDRESS,
        package: packagesOf(served),
        packageDefinition: packageDefinitionOf(served),
        gracefulShutdown: true,
      },
    },
  );
  service.enableShutdownHooks();
  await service.listen();
  return service;
}
