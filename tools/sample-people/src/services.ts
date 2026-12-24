import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { type AppsServer, AppsService } from '@orkult/contracts/apps';
import { connectTo } from '@orkult/contracts/calls';
import { type ChatServer, ChatService } from '@orkult/contracts/chat';
import { type CommunitiesServer, CommunitiesService } from '@orkult/contracts/communities';
import { type EventsServer, EventsService } from '@orkult/contracts/events';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { type MediaServer, MediaService } from '@orkult/contracts/media';
import { type MessagesServer, MessagesService } from '@orkult/contracts/messages';
import { type NotificationsServer, NotificationsService } from '@orkult/contracts/notifications';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { type QuestionsServer, QuestionsService } from '@orkult/contracts/questions';
import { type ScrapsServer, ScrapsService } from '@orkult/contracts/scraps';
import { type TestimonialsServer, TestimonialsService } from '@orkult/contracts/testimonials';

const DEADLINE_MS = 10_000;

// The ports of pnpm dev.
const accountsConnection = connectTo<AccountsServer>(
  AccountsService,
  'localhost:4711',
  DEADLINE_MS,
);
const profilesConnection = connectTo<ProfilesServer>(
  ProfilesService,
  'localhost:4712',
  DEADLINE_MS,
);
const friendsConnection = connectTo<FriendsServer>(FriendsService, 'localhost:4713', DEADLINE_MS);
const scrapsConnection = connectTo<ScrapsServer>(ScrapsService, 'localhost:4714', DEADLINE_MS);
const mediaConnection = connectTo<MediaServer>(MediaService, 'localhost:4715', DEADLINE_MS);
const communitiesConnection = connectTo<CommunitiesServer>(
  CommunitiesService,
  'localhost:4716',
  DEADLINE_MS,
);
const notificationsConnection = connectTo<NotificationsServer>(
  NotificationsService,
  'localhost:4718',
  DEADLINE_MS,
);
const messagesConnection = connectTo<MessagesServer>(
  MessagesService,
  'localhost:4720',
  DEADLINE_MS,
);
const chatConnection = connectTo<ChatServer>(ChatService, 'localhost:4721', DEADLINE_MS);
const eventsConnection = connectTo<EventsServer>(EventsService, 'localhost:4722', DEADLINE_MS);
const appsConnection = connectTo<AppsServer>(AppsService, 'localhost:4724', DEADLINE_MS);
const testimonialsConnection = connectTo<TestimonialsServer>(
  TestimonialsService,
  'localhost:4714',
  DEADLINE_MS,
);
const questionsConnection = connectTo<QuestionsServer>(
  QuestionsService,
  'localhost:4714',
  DEADLINE_MS,
);

export const accounts = accountsConnection.calls;
export const profiles = profilesConnection.calls;
export const friends = friendsConnection.calls;
export const scraps = scrapsConnection.calls;
export const testimonials = testimonialsConnection.calls;
export const questions = questionsConnection.calls;
export const media = mediaConnection.calls;
export const communities = communitiesConnection.calls;
export const notifications = notificationsConnection.calls;
export const messages = messagesConnection.calls;
export const chat = chatConnection.calls;
export const events = eventsConnection.calls;
export const apps = appsConnection.calls;

export function closeAll(): void {
  for (const connection of [
    accountsConnection,
    profilesConnection,
    friendsConnection,
    scrapsConnection,
    testimonialsConnection,
    questionsConnection,
    mediaConnection,
    communitiesConnection,
    notificationsConnection,
    messagesConnection,
    chatConnection,
    eventsConnection,
    appsConnection,
  ]) {
    connection.close();
  }
}
