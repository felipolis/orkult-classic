import { Module } from '@nestjs/common';
import { CassandraModule, LiveNotices, PostgresModule, RedisModule } from '@orkult/service-kit';
import { ChatController } from './chat.controller.js';
import { FriendsClient } from './clients/friends.client.js';
import { EventsReader } from './events/events.reader.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { LineStore } from './lines/line-store.js';
import { LinesService } from './lines/lines.service.js';
import { MinuteLimit } from './lines/minute-limit.js';
import { ChatListService } from './list/chat-list.service.js';
import { ChatSettings } from './list/chat-settings.js';
import { RecentScraps } from './list/recent-scraps.js';
import { ReportConversation } from './moderation/report-conversation.js';
import { PresenceService } from './presence/presence.service.js';
import { PresenceStore } from './presence/presence-store.js';

@Module({
  imports: [CassandraModule, PostgresModule, RedisModule],
  controllers: [ChatController],
  providers: [
    FriendsClient,
    LineStore,
    MinuteLimit,
    LinesService,
    ReportConversation,
    ChatSettings,
    ChatListService,
    RecentScraps,
    PresenceStore,
    PresenceService,
    ErasePerson,
    EventsReader,
    LiveNotices,
  ],
})
export class ChatModule {}
