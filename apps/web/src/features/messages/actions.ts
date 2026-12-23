'use server';

import { status } from '@grpc/grpc-js';
import { SendDenial, type SendMessageRequest } from '@orkult/contracts/messages';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { messages } from '@/server/messages.ts';
import { folderNamed } from './folder-key.ts';
import { FOLDERS } from './folders.ts';
import { messagesLink } from './links.ts';

// Who sends, reads or deletes is always whoever is signed in, never someone the request names.

export type Denial = 'empty' | 'tooLong' | 'noProfile' | 'nobody' | 'community';

/** What became of a message. "tryAgain": nothing was sent, and the same key may be sent again. */
export type SendResult =
  { sent: true } | { denial: Denial } | { waitSeconds: number } | { tryAgain: true };

/** Whom the box writes to: a person, one of one's groups, or the members of a community. */
export type Recipient = { kind: 'person' | 'group' | 'community'; id: string };

type Draft = {
  to: Recipient;
  subject: string;
  body: string;
  /** Made by the page for this message: however many times it arrives, it is sent once. */
  sendKey: string;
};

export async function sendMessage({ to, subject, body, sendKey }: Draft): Promise<SendResult> {
  const { account } = await requirePerson();
  try {
    const { outcome } = await messages().sendMessage({
      senderId: account.userId,
      sendKey,
      to: addressOf(to),
      subject,
      body,
    });
    if (outcome?.$case === 'sent') return { sent: true };
    if (outcome?.$case === 'waitSeconds') return { waitSeconds: outcome.value };
    return { denial: denialOf(outcome?.value) };
  } catch (error) {
    if (couldWork(error)) return { tryAgain: true };
    // An id that cannot be one, as a hand-made form would send.
    if ((error as { code?: unknown }).code === status.INVALID_ARGUMENT) {
      return { denial: 'nobody' };
    }
    throw error;
  }
}

/** "apagar", on the folder the person was looking at: to the trash, or from it for good. */
export async function deleteMessages(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const folder = folderNamed(read(form, 'folder'));
  const only = read(form, 'only');
  const messageIds = only ? [only] : readAll(form, 'message');
  if (messageIds.length > 0) {
    await ignoringBadIds(
      messages().deleteMessages({
        ownerId: account.userId,
        folder: FOLDERS[folder],
        messageIds,
      }),
    );
  }
  redirect(backTo(read(form, 'back')) ?? messagesLink(folder));
}

/** "denunciar spam": to the folder "spam", and to the staff. */
export async function reportSpam(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const only = read(form, 'only');
  const messageIds = only ? [only] : readAll(form, 'message');
  if (messageIds.length > 0) {
    const report = messages().reportSpam({ ownerId: account.userId, messageIds });
    const { reported } = await unlessInvalid(report, { reported: 0 });
    if (reported > 0) redirect(messagesLink('inbox', { spam: String(reported) }));
  }
  redirect(messagesLink());
}

/** "marcar como lida": every message checked. */
export async function markRead(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const messageIds = readAll(form, 'message');
  if (messageIds.length > 0) {
    await ignoringBadIds(messages().markRead({ ownerId: account.userId, messageIds }));
  }
  redirect(backTo(read(form, 'back')) ?? messagesLink());
}

function addressOf({ kind, id }: Recipient): SendMessageRequest['to'] {
  switch (kind) {
    case 'person':
      return { $case: 'personId', value: id };
    case 'group':
      return { $case: 'groupId', value: id };
    case 'community':
      return { $case: 'communityId', value: id };
  }
}

/** Ids that cannot be ones, or too many: there is nothing to do. */
async function ignoringBadIds(call: Promise<unknown>): Promise<void> {
  await call.catch((error: unknown) => {
    if ((error as { code?: unknown }).code !== status.INVALID_ARGUMENT) throw error;
  });
}

/** Back to the folder the change was made from; never to another site. */
function backTo(back: string): string | undefined {
  return /^\/(messages|spam)(\?|$)/.test(back) ? back : undefined;
}

/** A moment without Kafka or without one of the services: the same key works later. */
function couldWork(error: unknown): boolean {
  const code = (error as { code?: unknown }).code;
  return code === status.UNAVAILABLE || code === status.DEADLINE_EXCEEDED;
}

function denialOf(denial: SendDenial | undefined): Denial {
  switch (denial) {
    case SendDenial.SEND_DENIAL_EMPTY:
      return 'empty';
    case SendDenial.SEND_DENIAL_TOO_LONG:
      return 'tooLong';
    case SendDenial.SEND_DENIAL_NOBODY:
      return 'nobody';
    case SendDenial.SEND_DENIAL_COMMUNITY:
      return 'community';
    default:
      return 'noProfile';
  }
}
