import { Module } from '@nestjs/common';
import { PostgresModule } from '@orkult/service-kit';
import { AccountsReader } from './events/accounts.reader.js';
import { ProfilesService } from './general/profiles.service.js';
import { LeftoversCleaner } from './lifecycle/leftovers.cleaner.js';
import { PhotoStore } from './photos/photo-store.js';
import { PhotosService } from './photos/photos.service.js';
import { ProfilesController } from './profiles.controller.js';
import { FriendsClient } from './viewing/friends.client.js';

@Module({
  imports: [PostgresModule],
  controllers: [ProfilesController],
  providers: [
    ProfilesService,
    PhotoStore,
    PhotosService,
    LeftoversCleaner,
    FriendsClient,
    AccountsReader,
  ],
})
export class ProfilesModule {}
