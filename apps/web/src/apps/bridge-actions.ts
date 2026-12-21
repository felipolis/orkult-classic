'use server';

import { status } from '@grpc/grpc-js';
import { type CallError, type Calls, type Group, PROTOCOL } from '@orkult/app-sdk/protocol';
import {
  APP_DATA_KEY,
  MAX_ACTIVITY_TITLE,
  MAX_APP_DATA_BYTES,
  MAX_APP_DATA_KEYS,
  MAX_APP_MESSAGE_RECIPIENTS,
} from '@orkult/contracts/app-rules';
import {
  ActivityDenial,
  DataDenial,
  Group as GroupOf,
  MessageDenial,
  View,
} from '@orkult/contracts/apps';
import { MAX_MESSAGE_LENGTH, MAX_SUBJECT_LENGTH } from '@orkult/contracts/message-rules';
import { z } from 'zod';
import { getAccount } from '../account/session.ts';
import { apps } from '../server/apps.ts';
import type { OpenedFrame, ViewName } from './frame-types.ts';

// What an app asks through the page. The page passes it on as the app wrote it, so everything
// is checked here again; the viewer is always whoever is signed in, and Apps checks that the
// token is theirs.

export type BridgeAnswer<Result = unknown> = { result: Result } | { error: CallError };

const GROUPS: Record<Group, GroupOf> = {
  viewer: GroupOf.GROUP_VIEWER,
  owner: GroupOf.GROUP_OWNER,
  viewerFriends: GroupOf.GROUP_VIEWER_FRIENDS,
  ownerFriends: GroupOf.GROUP_OWNER_FRIENDS,
};
const VIEWS: Record<ViewName, View> = { canvas: View.VIEW_CANVAS, profile: View.VIEW_PROFILE };

const token = z.string().min(1).max(2_000);
const group = z.enum(['viewer', 'owner', 'viewerFriends', 'ownerFriends']);
const key = z.string().regex(APP_DATA_KEY);
const request = z.object({ protocol: z.literal(PROTOCOL), token }).and(
  z.discriminatedUnion('call', [
    z.object({ call: z.literal('people'), args: z.object({ group }) }),
    z.object({
      call: z.literal('getData'),
      args: z.object({ group, keys: z.array(key).max(MAX_APP_DATA_KEYS) }),
    }),
    z.object({
      call: z.literal('setData'),
      args: z.object({ key, value: z.string().max(MAX_APP_DATA_BYTES) }),
    }),
    z.object({
      call: z.literal('postActivity'),
      args: z.object({ title: z.string().trim().min(1).max(MAX_ACTIVITY_TITLE) }),
    }),
  ]),
);

const DATA_ERRORS: Partial<Record<DataDenial, CallError>> = {
  [DataDenial.DATA_DENIAL_TOO_BIG]: 'tooBig',
  [DataDenial.DATA_DENIAL_NOT_ADDED]: 'notAdded',
};
const ACTIVITY_ERRORS: Partial<Record<ActivityDenial, CallError>> = {
  [ActivityDenial.ACTIVITY_DENIAL_NOT_OWNER]: 'notOwner',
  [ActivityDenial.ACTIVITY_DENIAL_TURNED_OFF]: 'turnedOff',
  [ActivityDenial.ACTIVITY_DENIAL_TOO_MANY]: 'tooMany',
  [ActivityDenial.ACTIVITY_DENIAL_NOT_APPROVED]: 'notApproved',
};
const MESSAGE_ERRORS: Partial<Record<MessageDenial, CallError>> = {
  [MessageDenial.MESSAGE_DENIAL_TOO_MANY]: 'tooMany',
  [MessageDenial.MESSAGE_DENIAL_NOT_FRIENDS]: 'notFriends',
  [MessageDenial.MESSAGE_DENIAL_WAIT]: 'wait',
  [MessageDenial.MESSAGE_DENIAL_NOT_APPROVED]: 'notApproved',
};

/** A call of the app other than the message box and the height, which the page answers itself. */
export async function answerApp(asked: unknown): Promise<BridgeAnswer> {
  const parsed = request.safeParse(asked);
  if (!parsed.success) return { error: 'invalid' };
  const call = parsed.data;
  return bridged<unknown>(async (viewerId) => {
    const signed = { token: call.token, viewerId };
    switch (call.call) {
      case 'people': {
        const { people } = await apps().fetchPeople({ ...signed, group: GROUPS[call.args.group] });
        return { result: people satisfies Calls['people']['result'] };
      }
      case 'getData': {
        const { people } = await apps().getAppData({
          ...signed,
          group: GROUPS[call.args.group],
          keys: call.args.keys,
        });
        const result: Calls['getData']['result'] = Object.fromEntries(
          people.map(({ userId, values }) => [userId, values]),
        );
        return { result };
      }
      case 'setData': {
        const { denial } = await apps().updateAppData({ ...signed, ...call.args });
        return denial ? { error: DATA_ERRORS[denial] ?? 'invalid' } : { result: null };
      }
      case 'postActivity': {
        const { denial } = await apps().postActivity({ ...signed, title: call.args.title });
        return denial ? { error: ACTIVITY_ERRORS[denial] ?? 'invalid' } : { result: null };
      }
    }
  });
}

/** The names of the friends an app wants to write to, for the page's box; null if any is not. */
export async function messageRecipients(
  appToken: string,
  recipientIds: string[],
): Promise<BridgeAnswer<{ userId: string; name: string }[]>> {
  const ids = z.array(z.string().max(20)).min(1).max(MAX_APP_MESSAGE_RECIPIENTS);
  if (!token.safeParse(appToken).success || !ids.safeParse(recipientIds).success) {
    return { error: 'invalid' };
  }
  return bridged<{ userId: string; name: string }[]>(async (viewerId) => {
    const { people } = await apps().fetchPeople({
      token: appToken,
      viewerId,
      group: GroupOf.GROUP_VIEWER_FRIENDS,
    });
    const friends = new Map(people.map((person) => [person.userId, person.name]));
    const named = [...new Set(recipientIds)].map((userId) => ({
      userId,
      name: friends.get(userId) ?? '',
    }));
    return named.every(({ name }) => name) ? { result: named } : { error: 'notFriends' };
  });
}

/** "enviar" in the page's box: the message as the person left it. */
export async function sendAppMessage(message: {
  token: string;
  recipientIds: string[];
  title: string;
  body: string;
  sendKey: string;
}): Promise<BridgeAnswer<null>> {
  const parsed = z
    .object({
      token,
      recipientIds: z.array(z.string().max(20)).min(1).max(MAX_APP_MESSAGE_RECIPIENTS),
      title: z.string().trim().min(1).max(MAX_SUBJECT_LENGTH),
      body: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
      sendKey: z.uuid(),
    })
    .safeParse(message);
  if (!parsed.success) return { error: 'invalid' };
  return bridged<null>(async (viewerId) => {
    const { denial } = await apps().sendAppMessage({ ...parsed.data, viewerId });
    return denial ? { error: MESSAGE_ERRORS[denial] ?? 'invalid' } : { result: null };
  });
}

/** The view opened again, with a new token: after its hour, or when the app said it was over. */
export async function reopenApp(
  ownerId: string,
  appId: string,
  view: ViewName,
): Promise<OpenedFrame | null> {
  const account = await getAccount();
  const ids = z.object({
    ownerId: z.string().max(20),
    appId: z.uuid(),
    view: z.enum(['canvas', 'profile']),
  });
  if (!account || !ids.safeParse({ ownerId, appId, view }).success) return null;
  try {
    const { opened } = await apps().openApp({
      viewerId: account.userId,
      ownerId,
      appId,
      view: VIEWS[view],
    });
    return opened ?? null;
  } catch (error) {
    if ((error as { code?: unknown }).code === status.INVALID_ARGUMENT) return null;
    throw error;
  }
}

/** Runs the call as whoever is signed in, and turns the refusals of Apps into the app's errors. */
async function bridged<Result>(
  call: (viewerId: string) => Promise<BridgeAnswer<Result>>,
): Promise<BridgeAnswer<Result>> {
  const account = await getAccount();
  if (!account) return { error: 'expired' };
  try {
    return await call(account.userId);
  } catch (error) {
    switch ((error as { code?: unknown }).code) {
      case status.UNAUTHENTICATED:
      case status.PERMISSION_DENIED:
        return { error: 'expired' };
      case status.INVALID_ARGUMENT:
        return { error: 'invalid' };
      case status.UNAVAILABLE:
      case status.DEADLINE_EXCEEDED:
        return { error: 'unavailable' };
      default:
        throw error;
    }
  }
}
