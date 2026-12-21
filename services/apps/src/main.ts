import { AppsService } from '@orkult/contracts/apps';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { AppsModule } from './apps.module.js';

await runService(AppsModule, [AppsService], [PostgresModule, CassandraModule]);
