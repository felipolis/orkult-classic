import { Injectable } from '@nestjs/common';
import {
  ACTIVITIES_PER_DAY,
  APP_MESSAGES_PER_DAY,
  MAX_APP_DATA_BYTES,
} from '@orkult/contracts/app-rules';
import {
  ActivityDenial,
  DataDenial,
  Group,
  MessageDenial,
  type Person,
  type PersonData,
} from '@orkult/contracts/apps';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { announce, inTransaction, lockPeople, readSettings, uuidFrom } from '@orkult/service-kit';
import { Pool } from 'pg';
import { z } from 'zod';
import { AdditionsService } from '../additions/additions.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { CheckedSession } from '../frames/frames.service.js';
import { People } from '../people/people.clients.js';
import { AppDataStore } from './app-data.store.js';

/** What the person typed in the page's own box: the app only suggested it. */
export type AppMessage = { recipientIds: string[]; title: string; body: string; sendKey: string };

/** What an app may read and do, always as the person using it. */
@Injectable()
export class BridgeService {
  private readonly site = new URL(readSettings({ SITE_URL: z.url() }).SITE_URL).origin;

  constructor(
    private readonly pool: Pool,
    private readonly people: People,
    private readonly additions: AdditionsService,
    private readonly catalog: CatalogService,
    private readonly data: AppDataStore,
  ) {}

  /** Names and photos; never an e-mail, phone, birthday or address. */
  async fetchPeople(session: CheckedSession, group: Group): Promise<Person[]> {
    const userIds = await this.members(session, group);
    const [cards, having] = await Promise.all([
      this.people.cards(userIds),
      this.additions.havingIt(session.appId, userIds),
    ]);
    return cards.map((card) => ({
      userId: card.userId,
      name: `${card.firstName} ${card.lastName}`.trim(),
      // A photo the staff marked unsafe is never handed to an app.
      photoUrl: card.smallPhoto && !card.unsafe ? `${this.site}${card.smallPhoto}` : '',
      profileUrl: `${this.site}/profile?uid=${card.userId}`,
      hasApp: having.has(card.userId),
    }));
  }

  /** The data of those in the group who have the app; the others have none. */
  async getData(session: CheckedSession, group: Group, keys: string[]): Promise<PersonData[]> {
    const members = await this.members(session, group);
    const having = await this.additions.havingIt(session.appId, members);
    const userIds = members.filter((userId) => having.has(userId));
    const found = await this.data.readMany(session.appId, userIds);
    const wanted = new Set(keys);
    return userIds.map((userId, index) => ({
      userId,
      values: Object.fromEntries(
        [...(found[index] ?? new Map<string, string>())].filter(
          ([key]) => wanted.size === 0 || wanted.has(key),
        ),
      ),
    }));
  }

  /**
   * Only the viewer's own data, and only when they have the app themselves. The person is held
   * meanwhile, so two writes at once never pass 10 KB together and removing the app waits.
   */
  async updateData(
    session: CheckedSession,
    key: string,
    value: string,
  ): Promise<DataDenial | undefined> {
    const { appId, viewerId } = session;
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, viewerId);
      if (!(await this.additions.addition(viewerId, appId, transaction))) {
        return DataDenial.DATA_DENIAL_NOT_ADDED;
      }
      if (!value) {
        await this.data.remove(appId, viewerId, key);
        return undefined;
      }
      const values = await this.data.read(appId, viewerId);
      values.set(key, value);
      if (bytesOf(values) > MAX_APP_DATA_BYTES) return DataDenial.DATA_DENIAL_TOO_BIG;
      await this.data.write(appId, viewerId, key, value);
      return undefined;
    });
  }

  /**
   * An update to the owner's friends: only the owner's own use, three an app a day. The app is
   * held meanwhile, so it is never posted after the app was taken down.
   */
  async postActivity(session: CheckedSession, title: string): Promise<ActivityDenial | undefined> {
    const { appId, viewerId } = session;
    if (viewerId !== session.ownerId) return ActivityDenial.ACTIVITY_DENIAL_NOT_OWNER;
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, viewerId);
      const app = await this.catalog.held(appId, transaction);
      if (app?.state !== 'approved') return ActivityDenial.ACTIVITY_DENIAL_NOT_APPROVED;
      const addition = await this.additions.addition(viewerId, appId, transaction);
      if (!addition?.postsUpdates) return ActivityDenial.ACTIVITY_DENIAL_TURNED_OFF;
      const { rows } = await transaction.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM activities
         WHERE user_id = $1 AND app_id = $2 AND posted_at > now() - interval '1 day'`,
        [viewerId, appId],
      );
      if ((rows[0]?.count ?? 0) >= ACTIVITIES_PER_DAY)
        return ActivityDenial.ACTIVITY_DENIAL_TOO_MANY;
      await transaction.query('INSERT INTO activities (user_id, app_id) VALUES ($1, $2)', [
        viewerId,
        appId,
      ]);
      // Keyed by the app, as its leaving: taken back, nothing it posted comes after.
      await announce(transaction, {
        topic: 'apps',
        key: appId,
        payload: AppsAnnouncement.encode({
          announcement: {
            $case: 'activity',
            value: { userId: viewerId, appId, appTitle: app.title, title },
          },
        }).finish(),
      });
      return undefined;
    });
  }

  /**
   * A message of Orkult from the viewer to friends of theirs, ten a day with every app. Counted
   * before it goes, a recipient once for each key of a sending: a second try neither counts nor
   * goes twice, and adding others to it counts them.
   */
  async sendMessage(
    session: CheckedSession,
    message: AppMessage,
  ): Promise<MessageDenial | undefined> {
    const { viewerId } = session;
    if (session.app.state !== 'approved') return MessageDenial.MESSAGE_DENIAL_NOT_APPROVED;
    const recipients = [...new Set(message.recipientIds)];
    const friends = new Set(await this.people.closeFriends(viewerId, recipients));
    if (!recipients.every((recipientId) => friends.has(recipientId))) {
      return MessageDenial.MESSAGE_DENIAL_NOT_FRIENDS;
    }
    const denial = await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, viewerId);
      const { rows } = await transaction.query<{ sent: number; counted: string[] }>(
        `SELECT count(*)::int AS sent,
           coalesce(array_agg(recipient_id::text) FILTER (WHERE send_key = $2), '{}') AS counted
         FROM app_messages WHERE user_id = $1 AND sent_at > now() - interval '1 day'`,
        [viewerId, message.sendKey],
      );
      const { sent, counted } = rows[0] ?? { sent: 0, counted: [] };
      // Only whom this key did not count yet: a second try with others is a new sending.
      const already = new Set(counted);
      const added = recipients.filter((recipientId) => !already.has(recipientId)).length;
      if (sent + added > APP_MESSAGES_PER_DAY) return MessageDenial.MESSAGE_DENIAL_TOO_MANY;
      await transaction.query(
        `INSERT INTO app_messages (user_id, send_key, recipient_id)
         SELECT $1, $2, unnest($3::bigint[]) ON CONFLICT DO NOTHING`,
        [viewerId, message.sendKey, recipients],
      );
      return undefined;
    });
    if (denial) return denial;
    for (const recipientId of recipients) {
      const { outcome } = await this.people.send(
        viewerId,
        // One key a recipient, the same on every try.
        uuidFrom(`${message.sendKey}:${recipientId}`),
        recipientId,
        message.title,
        message.body,
      );
      // A recipient who left meanwhile is skipped; the hour's limit of Mensagens stops the rest,
      // which a second try sends without counting them again.
      if (outcome?.$case === 'waitSeconds') return MessageDenial.MESSAGE_DENIAL_WAIT;
    }
    return undefined;
  }

  /** Who a group of OpenSocial is, for this session. */
  private async members(session: CheckedSession, group: Group): Promise<string[]> {
    switch (group) {
      case Group.GROUP_VIEWER:
        return [session.viewerId];
      case Group.GROUP_OWNER:
        return [session.ownerId];
      // The list of friends is what one lets an app read by adding it: from someone who only
      // opened a friend's box, it gets a name and a photo.
      case Group.GROUP_VIEWER_FRIENDS:
        return (await this.additions.addition(session.viewerId, session.appId))
          ? this.people.friendsOf(session.viewerId)
          : [];
      case Group.GROUP_OWNER_FRIENDS:
        return this.people.friendsOf(session.ownerId);
      default:
        return [];
    }
  }
}

/** Every key and value, as UTF-8. */
function bytesOf(values: Map<string, string>): number {
  let bytes = 0;
  for (const [key, value] of values) bytes += Buffer.byteLength(key) + Buffer.byteLength(value);
  return bytes;
}
