import { Module } from '@nestjs/common';
import { Geocoding } from '@orkult/geocoding';
import { Flood, PostgresModule, RedisModule } from '@orkult/service-kit';
import { EventsService } from './events/events.service.js';
import { EventsController } from './events.controller.js';
import { GuestsService } from './guests/guests.service.js';
import { AccountsReader } from './lifecycle/accounts.reader.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { FriendsClient } from './people/friends.client.js';
import { EventPlacesWorker } from './places/event-places.worker.js';

@Module({
  imports: [PostgresModule, RedisModule],
  controllers: [EventsController],
  providers: [
    Flood,
    FriendsClient,
    Geocoding,
    EventsService,
    GuestsService,
    ErasePerson,
    AccountsReader,
    EventPlacesWorker,
  ],
})
export class EventsModule {}
