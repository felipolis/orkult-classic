import { CommunitiesService } from '@orkult/contracts/communities';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { CommunitiesModule } from './communities.module.js';

await runService(CommunitiesModule, [CommunitiesService], [CassandraModule, PostgresModule]);
