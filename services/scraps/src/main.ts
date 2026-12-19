import { ScrapsService } from '@orkult/contracts/scraps';
import { CassandraModule, runService } from '@orkult/service-kit';
import { ScrapsModule } from './scraps.module.js';

await runService(ScrapsModule, [ScrapsService], CassandraModule);
