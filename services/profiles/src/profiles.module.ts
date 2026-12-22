import { Module } from '@nestjs/common';
import { CassandraModule, PostgresModule } from '@orkult/service-kit';
import { BirthdaysService } from './birthdays/birthdays.service.js';
import { CrushesService } from './crushes/crushes.service.js';
import { EventsReader } from './events/events.reader.js';
import { FeedFetcher } from './feeds/feed-fetcher.js';
import { FeedsReader } from './feeds/feeds.reader.js';
import { FeedsService } from './feeds/feeds.service.js';
import { FieldsService } from './fields/fields.service.js';
import { InterestsService } from './fields/interests.service.js';
import { ProfilesService } from './general/profiles.service.js';
import { LeftoversCleaner } from './lifecycle/leftovers.cleaner.js';
import { ReportProfile } from './moderation/report-profile.js';
import { PhotoStore } from './photos/photo-store.js';
import { PhotosService } from './photos/photos.service.js';
import { ProfilesController } from './profiles.controller.js';
import { RatingsService } from './ratings/ratings.service.js';
import { StatusService } from './status/status.service.js';
import { FriendsClient } from './viewing/friends.client.js';
import { VisitsService } from './visits/visits.service.js';

@Module({
  imports: [PostgresModule, CassandraModule],
  controllers: [ProfilesController],
  providers: [
    ProfilesService,
    BirthdaysService,
    PhotoStore,
    ReportProfile,
    PhotosService,
    LeftoversCleaner,
    FriendsClient,
    EventsReader,
    StatusService,
    FieldsService,
    InterestsService,
    RatingsService,
    VisitsService,
    CrushesService,
    FeedFetcher,
    FeedsService,
    FeedsReader,
  ],
})
export class ProfilesModule {}
