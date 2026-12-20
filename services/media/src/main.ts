import { MediaService } from '@orkult/contracts/media';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { MediaModule } from './media.module.js';

await runService(MediaModule, [MediaService], [CassandraModule, PostgresModule]);
