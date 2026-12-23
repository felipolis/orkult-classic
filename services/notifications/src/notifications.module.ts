import { Module } from '@nestjs/common';
import { CassandraModule, LiveNotices, PostgresModule, RedisModule } from '@orkult/service-kit';
import { EmailsRepository } from './emails/emails.repository.js';
import { Mailer } from './emails/mailer.js';
import { OldEmailsCleaner } from './emails/old-emails.cleaner.js';
import { UnsubscribeLinks } from './emails/unsubscribe.js';
import { EventsReader } from './events/events.reader.js';
import { PeopleClient } from './events/people.client.js';
import { NoticeEvents } from './notices/notice-events.js';
import { NoticesService } from './notices/notices.service.js';
import { NotificationsController } from './notifications.controller.js';
import { SettingsService } from './settings/settings.service.js';
import { FanOut } from './updates/fan-out.js';
import { FriendsClient } from './updates/friends.client.js';
import { MediaClient } from './updates/media.client.js';
import { OldUpdatesCleaner } from './updates/old-updates.cleaner.js';
import { UpdateStore } from './updates/update-store.js';
import { UpdatesRepository } from './updates/updates.repository.js';
import { UpdatesService } from './updates/updates.service.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [NotificationsController],
  providers: [
    EmailsRepository,
    Mailer,
    UnsubscribeLinks,
    OldEmailsCleaner,
    EventsReader,
    PeopleClient,
    SettingsService,
    NoticeEvents,
    NoticesService,
    FanOut,
    FriendsClient,
    MediaClient,
    LiveNotices,
    OldUpdatesCleaner,
    UpdateStore,
    UpdatesRepository,
    UpdatesService,
  ],
})
export class NotificationsModule {}
