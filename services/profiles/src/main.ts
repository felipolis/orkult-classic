import { ProfilesService } from '@orkult/contracts/profiles';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { ProfilesModule } from './profiles.module.js';

await runService(ProfilesModule, [ProfilesService], [PostgresModule, CassandraModule]);
