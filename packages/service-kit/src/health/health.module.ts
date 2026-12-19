import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { HealthController } from './health.controller.js';

@Module({})
class HealthModule {}

/** The health check, looking at the database the given module provides a DatabaseProbe for. */
export function healthWatching(database: Type): DynamicModule {
  return { module: HealthModule, imports: [database], controllers: [HealthController] };
}
