import { Module } from '@nestjs/common';
import { CassandraModule, PostgresModule, RedisModule } from '@orkult/service-kit';
import { CommunitiesService } from './communities/communities.service.js';
import { CommunitiesController } from './communities.controller.js';
import { CommunityEventsService } from './community-events/community-events.service.js';
import { EventsReader } from './events/events.reader.js';
import { Flood } from './forum/flood.js';
import { ForumService } from './forum/forum.service.js';
import { PostStore } from './forum/post-store.js';
import { Cleanup } from './lifecycle/cleanup.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { MembersService } from './members/members.service.js';
import { ValidationsService } from './members/validations.service.js';
import { Reports } from './moderation/reports.js';
import { ProfilesClient } from './people/profiles.client.js';
import { PhotoStore } from './photos/photo-store.js';
import { PhotosService } from './photos/photos.service.js';
import { PollsService } from './polls/polls.service.js';
import { RolesService } from './roles/roles.service.js';
import { CountsAnnouncer } from './search/counts.announcer.js';
import { SearchableService } from './search/searchable.service.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [CommunitiesController],
  providers: [
    ProfilesClient,
    PhotoStore,
    Reports,
    PostStore,
    Flood,
    CommunitiesService,
    PhotosService,
    MembersService,
    ValidationsService,
    RolesService,
    ForumService,
    PollsService,
    CommunityEventsService,
    ErasePerson,
    Cleanup,
    EventsReader,
    CountsAnnouncer,
    SearchableService,
  ],
})
export class CommunitiesModule {}
