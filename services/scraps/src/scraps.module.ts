import { Module } from '@nestjs/common';
import {
  CassandraModule,
  Limits,
  LiveNotices,
  PostgresModule,
  RedisModule,
} from '@orkult/service-kit';
import { MediaClient } from './clients/media.client.js';
import { PeopleClient } from './clients/people.client.js';
import { EventsReader } from './events/events.reader.js';
import { CounterCheck } from './lifecycle/counter-check.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { PrivacyService } from './privacy/privacy.service.js';
import { QuestionsController } from './questions/questions.controller.js';
import { QuestionsService } from './questions/questions.service.js';
import { Routing } from './questions/routing.js';
import { ScrapbookService } from './reading/scrapbook.service.js';
import { ScrapsController } from './scraps.controller.js';
import { SpamService } from './spam/spam.service.js';
import { TestimonialsController } from './testimonials/testimonials.controller.js';
import { TestimonialsService } from './testimonials/testimonials.service.js';
import { DeleteService } from './writing/delete.service.js';
import { InARow } from './writing/in-a-row.js';
import { ScrapEvents } from './writing/scrap-events.js';
import { ScrapStore } from './writing/scrap-store.js';
import { SendService } from './writing/send.service.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [ScrapsController, TestimonialsController, QuestionsController],
  providers: [
    PeopleClient,
    MediaClient,
    ScrapStore,
    ScrapEvents,
    InARow,
    SendService,
    DeleteService,
    SpamService,
    ScrapbookService,
    ErasePerson,
    CounterCheck,
    EventsReader,
    LiveNotices,
    TestimonialsService,
    QuestionsService,
    Routing,
    Limits,
    PrivacyService,
  ],
})
export class ScrapsModule {}
