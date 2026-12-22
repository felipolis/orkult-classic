import { QuestionsService } from '@orkult/contracts/questions';
import { ScrapsService } from '@orkult/contracts/scraps';
import { TestimonialsService } from '@orkult/contracts/testimonials';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { ScrapsModule } from './scraps.module.js';

await runService(
  ScrapsModule,
  [ScrapsService, TestimonialsService, QuestionsService],
  [CassandraModule, PostgresModule],
);
