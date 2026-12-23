import { Module } from '@nestjs/common';
import { Flood, PostgresModule, RedisModule } from '@orkult/service-kit';
import { BookmarksService } from './bookmarks/bookmarks.service.js';
import { EventsReader } from './events/events.reader.js';
import { FriendsController } from './friends.controller.js';
import { FriendshipsService } from './friendships/friendships.service.js';
import { GroupsService } from './groups/groups.service.js';
import { IgnoresService } from './ignores/ignores.service.js';
import { InvitationsService } from './invitations/invitations.service.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { ExpiredRowsCleaner } from './lifecycle/expired-rows.cleaner.js';
import { RelationService } from './relation/relation.service.js';
import { RelationCache } from './relation/relation-cache.js';
import { ReportedRequestsService } from './requests/reported-requests.service.js';
import { RequestsService } from './requests/requests.service.js';

@Module({
  imports: [PostgresModule, RedisModule],
  controllers: [FriendsController],
  providers: [
    Flood,
    RelationCache,
    RelationService,
    RequestsService,
    ReportedRequestsService,
    FriendshipsService,
    GroupsService,
    IgnoresService,
    BookmarksService,
    InvitationsService,
    ErasePerson,
    ExpiredRowsCleaner,
    EventsReader,
  ],
})
export class FriendsModule {}
