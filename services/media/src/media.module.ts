import { Module } from '@nestjs/common';
import { CassandraModule, Flood, PostgresModule, RedisModule } from '@orkult/service-kit';
import { AlbumAccess } from './albums/album-access.js';
import { AlbumsService } from './albums/albums.service.js';
import { EventsClient } from './clients/events.client.js';
import { PeopleClient } from './clients/people.client.js';
import { CommentsService } from './comments/comments.service.js';
import { EventsReader } from './events/events.reader.js';
import { FileStore } from './files/file-store.js';
import { Cleanup } from './lifecycle/cleanup.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { MediaController } from './media.controller.js';
import { ImageScreening } from './moderation/image-screening.js';
import { ReportPhoto } from './moderation/report-photo.js';
import { PhotoSettingsService } from './photos/photo-settings.service.js';
import { PhotosService } from './photos/photos.service.js';
import { UploadService } from './photos/upload.service.js';
import { SharesService } from './shares/shares.service.js';
import { SummaryService } from './summary/summary.service.js';
import { TagsService } from './tags/tags.service.js';
import { VideosService } from './videos/videos.service.js';
import { YouTube } from './videos/youtube.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [MediaController],
  providers: [
    Flood,
    PeopleClient,
    PhotoSettingsService,
    EventsClient,
    FileStore,
    AlbumAccess,
    AlbumsService,
    UploadService,
    TagsService,
    CommentsService,
    PhotosService,
    ReportPhoto,
    ImageScreening,
    SharesService,
    YouTube,
    VideosService,
    SummaryService,
    ErasePerson,
    Cleanup,
    EventsReader,
  ],
})
export class MediaModule {}
