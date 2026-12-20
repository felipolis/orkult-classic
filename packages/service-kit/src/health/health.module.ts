import { type DynamicModule, Module } from '@nestjs/common';
import { type DatabaseModule, type DatabaseProbe, DatabaseProbes } from './database-probe.js';
import { HealthController } from './health.controller.js';

@Module({})
class HealthModule {}

/** The health check, looking at every database the service keeps its data in. */
export function healthWatching(databases: DatabaseModule[]): DynamicModule {
  return {
    module: HealthModule,
    imports: databases,
    providers: [
      {
        provide: DatabaseProbes,
        useFactory: (...probes: DatabaseProbe[]) => new DatabaseProbes(probes),
        inject: databases.map((database) => database.probe),
      },
    ],
    controllers: [HealthController],
  };
}
