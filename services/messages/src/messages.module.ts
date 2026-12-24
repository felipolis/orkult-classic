import { Module } from '@nestjs/common';
import { CassandraModule, LiveNotices, RedisModule } from '@orkult/service-kit';
import { PeopleClient } from './clients/people.client.js';
import { EventsReader } from './events/events.reader.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { MessagesController } from './messages.controller.js';
import { FoldersService } from './reading/folders.service.js';
import { SpamService } from './spam/spam.service.js';
import { HourlyLimit } from './writing/hourly-limit.js';
import { MessageEvents } from './writing/message-events.js';
import { MessageStore } from './writing/message-store.js';
import { SendService } from './writing/send.service.js';

@Module({
  imports: [CassandraModule, RedisModule],
  controllers: [MessagesController],
  providers: [
    PeopleClient,
    MessageStore,
    MessageEvents,
    HourlyLimit,
    SendService,
    FoldersService,
    SpamService,
    ErasePerson,
    EventsReader,
    LiveNotices,
  ],
})
export class MessagesModule {}
