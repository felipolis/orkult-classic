import { Module } from '@nestjs/common';
import { CassandraModule, Flood, PostgresModule, RedisModule } from '@orkult/service-kit';
import { FriendsClient } from './clients/friends.client.js';
import { ProfilesClient } from './clients/profiles.client.js';
import { CommunitiesService } from './communities/communities.service.js';
import { CommunitiesController } from './communities.controller.js';
import { CommunityEventsService } from './community-events/community-events.service.js';
import { EventsReader } from './events/events.reader.js';
import { ForumService } from './forum/forum.service.js';
import { PostStore } from './forum/post-store.js';
import { Sweeps } from './forum/sweeps.js';
import { Cleanup } from './lifecycle/cleanup.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { InvitationsService } from './members/invitations.service.js';
import { ManagingService } from './members/managing.service.js';
import { MembersService } from './members/members.service.js';
import { ValidationsService } from './members/validations.service.js';
import { Reports } from './moderation/reports.js';
import { PhotoStore } from './photos/photo-store.js';
import { PhotosService } from './photos/photos.service.js';
import { PollCommentsService } from './polls/poll-comments.service.js';
import { PollsService } from './polls/polls.service.js';
import { RelatedFinder } from './related/related.finder.js';
import { RelatedService } from './related/related.service.js';
import { RolesService } from './roles/roles.service.js';
import { CountsAnnouncer } from './search/counts.announcer.js';
import { SearchableService } from './search/searchable.service.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [CommunitiesController],
  providers: [
    ProfilesClient,
    FriendsClient,
    PhotoStore,
    Reports,
    PostStore,
    Flood,
    CommunitiesService,
    PhotosService,
    MembersService,
    ValidationsService,
    ManagingService,
    InvitationsService,
    RolesService,
    RelatedService,
    RelatedFinder,
    ForumService,
    Sweeps,
    PollsService,
    PollCommentsService,
    CommunityEventsService,
    ErasePerson,
    Cleanup,
    EventsReader,
    CountsAnnouncer,
    SearchableService,
  ],
})
export class CommunitiesModule {}
