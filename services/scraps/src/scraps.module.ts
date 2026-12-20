import { Module } from '@nestjs/common';
import { CassandraModule, PostgresModule, RedisModule } from '@orkult/service-kit';
import { EventsReader } from './events/events.reader.js';
import { CounterCheck } from './lifecycle/counter-check.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { LiveNotices } from './live/live-notices.js';
import { MediaClient } from './media/media.client.js';
import { PeopleClient } from './people/people.client.js';
import { ScrapbookService } from './reading/scrapbook.service.js';
import { ScrapsController } from './scraps.controller.js';
import { TestimonialsController } from './testimonials/testimonials.controller.js';
import { TestimonialsService } from './testimonials/testimonials.service.js';
import { DeleteService } from './writing/delete.service.js';
import { InARow } from './writing/in-a-row.js';
import { ScrapEvents } from './writing/scrap-events.js';
import { ScrapStore } from './writing/scrap-store.js';
import { SendService } from './writing/send.service.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [ScrapsController, TestimonialsController],
  providers: [
    PeopleClient,
    MediaClient,
    ScrapStore,
    ScrapEvents,
    InARow,
    SendService,
    DeleteService,
    ScrapbookService,
    ErasePerson,
    CounterCheck,
    EventsReader,
    LiveNotices,
    TestimonialsService,
  ],
})
export class ScrapsModule {}
