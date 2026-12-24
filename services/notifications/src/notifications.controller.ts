import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  type ChooseUpdatesGroupRequest,
  type ChooseUpdatesGroupResponse,
  EmailKind,
  type GetSettingsRequest,
  type GetSettingsResponse,
  type HideUpdateRequest,
  type HideUpdateResponse,
  type ListFriendUpdatesRequest,
  type ListFriendUpdatesResponse,
  type ListMyUpdatesRequest,
  type ListMyUpdatesResponse,
  type ListUpdatesRequest,
  type ListUpdatesResponse,
  type NotificationsServer,
  type SaveEmailSettingsRequest,
  type SaveEmailSettingsResponse,
  type SaveUpdateSettingsRequest,
  type SaveUpdateSettingsResponse,
  type UnsubscribeRequest,
  type UnsubscribeResponse,
} from '@orkult/contracts/notifications';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { FriendsClient } from './clients/friends.client.js';
import { PeopleClient } from './clients/people.client.js';
import { EmailsRepository } from './emails/emails.repository.js';
import { UnsubscribeLinks } from './emails/unsubscribe.js';
import { choiceOf } from './settings/email-choices.js';
import { SettingsService } from './settings/settings.service.js';
import { UpdatesService } from './updates/updates.service.js';

/** Version 7 uuids only: the ids of updates. */
const updateId = z.uuid({ version: 'v7' });
const listUpdatesRequest = z.object({
  viewerId: databaseId,
  since: z.number().int().min(0).optional(),
  after: updateId.optional(),
});
const listFriendUpdatesRequest = z.object({
  viewerId: databaseId,
  friendId: databaseId,
  after: updateId.optional(),
});
const listMyUpdatesRequest = z.object({ ownerId: databaseId, after: updateId.optional() });
const hideUpdateRequest = z.object({ ownerId: databaseId, updateId });
const userRequest = z.object({ userId: databaseId });
const saveUpdateSettingsRequest = z.object({
  userId: databaseId,
  hideMyUpdates: z.boolean(),
  hideFriendsUpdates: z.boolean(),
});
const chooseUpdatesGroupRequest = z.object({ userId: databaseId, groupId: databaseId.optional() });
const saveEmailSettingsRequest = z.object({
  userId: databaseId,
  emails: z
    .array(z.object({ kind: z.enum(EmailKind), wanted: z.boolean(), byMessage: z.boolean() }))
    .max(20),
  scrapAlerts: z.boolean(),
});
const unsubscribeRequest = z.object({ token: z.string().max(200) });

/** Receives the gRPC calls of Notificações, refuses the malformed ones and hands the rest over. */
@Controller()
export class NotificationsController implements Calls<NotificationsServer> {
  constructor(
    private readonly updates: UpdatesService,
    private readonly settings: SettingsService,
    private readonly emails: EmailsRepository,
    private readonly links: UnsubscribeLinks,
    private readonly friends: FriendsClient,
    private readonly people: PeopleClient,
  ) {}

  @GrpcMethod('Notifications', 'listUpdates')
  listUpdates(request: ListUpdatesRequest): Promise<ListUpdatesResponse> {
    const { viewerId, since, after } = check(listUpdatesRequest, request);
    return this.updates.list(viewerId, since, after);
  }

  @GrpcMethod('Notifications', 'listFriendUpdates')
  listFriendUpdates(request: ListFriendUpdatesRequest): Promise<ListFriendUpdatesResponse> {
    const { viewerId, friendId, after } = check(listFriendUpdatesRequest, request);
    return this.updates.ofFriend(viewerId, friendId, after);
  }

  @GrpcMethod('Notifications', 'listMyUpdates')
  listMyUpdates(request: ListMyUpdatesRequest): Promise<ListMyUpdatesResponse> {
    const { ownerId, after } = check(listMyUpdatesRequest, request);
    return this.updates.mine(ownerId, after);
  }

  @GrpcMethod('Notifications', 'hideUpdate')
  async hideUpdate(request: HideUpdateRequest): Promise<HideUpdateResponse> {
    const { ownerId, updateId } = check(hideUpdateRequest, request);
    await this.updates.hide(ownerId, updateId);
    return {};
  }

  @GrpcMethod('Notifications', 'getSettings')
  async getSettings(request: GetSettingsRequest): Promise<GetSettingsResponse> {
    const { userId } = check(userRequest, request);
    return { settings: await this.settings.of(userId) };
  }

  @GrpcMethod('Notifications', 'saveUpdateSettings')
  async saveUpdateSettings(
    request: SaveUpdateSettingsRequest,
  ): Promise<SaveUpdateSettingsResponse> {
    const { userId, ...settings } = check(saveUpdateSettingsRequest, request);
    await this.settings.saveUpdates(userId, settings);
    return {};
  }

  @GrpcMethod('Notifications', 'chooseUpdatesGroup')
  async chooseUpdatesGroup(
    request: ChooseUpdatesGroupRequest,
  ): Promise<ChooseUpdatesGroupResponse> {
    const { userId, groupId } = check(chooseUpdatesGroupRequest, request);
    if (groupId && !(await this.friends.hasGroup(userId, groupId))) refuse('not a group of theirs');
    await this.settings.chooseGroup(userId, groupId);
    return {};
  }

  @GrpcMethod('Notifications', 'saveEmailSettings')
  async saveEmailSettings(request: SaveEmailSettingsRequest): Promise<SaveEmailSettingsResponse> {
    const { userId, ...notices } = check(saveEmailSettingsRequest, request);
    await this.settings.saveNotices(userId, notices);
    return {};
  }

  @GrpcMethod('Notifications', 'unsubscribe')
  async unsubscribe(request: UnsubscribeRequest): Promise<UnsubscribeResponse> {
    const { token } = check(unsubscribeRequest, request);
    const what = this.links.read(token);
    if (!what) return { result: { $case: 'invalid', value: true } };
    if ('addressHash' in what) {
      await this.emails.block(what.addressHash);
      return { result: { $case: 'addressBlocked', value: true } };
    }
    // A link outlives its account: once the person left, there is nothing to turn off.
    if (!(await this.people.mailbox(what.userId)))
      return { result: { $case: 'invalid', value: true } };
    await this.settings.turnOff(what.userId, what.kind);
    const turnedOff = choiceOf(what.kind)?.choice ?? EmailKind.EMAIL_KIND_UNSPECIFIED;
    return { result: { $case: 'turnedOff', value: turnedOff } };
  }
}
