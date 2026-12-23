'use server';

import { status } from '@grpc/grpc-js';
import { MAX_SCRAPS_DELETED } from '@orkult/contracts/scrap-rules';
import { SendDenial } from '@orkult/contracts/scraps';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { spamLink } from '@/features/spam/links.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { scraps } from '@/server/scraps.ts';
import { scrapsLink } from './links.ts';
import { type ScrapView, viewsOf } from './scrap-view.ts';

// Who writes, reads or deletes is always whoever is signed in, never someone the request names.

export type Denial =
  'empty' | 'tooLong' | 'richOnlyForFriends' | 'noProfile' | 'noPhoto' | 'notAllowed';

/** What became of a scrap. "tryAgain": nothing was written, and the same key may be sent again. */
export type SendResult =
  { sent: true } | { denial: Denial } | { waitSeconds: number } | { tryAgain: true };

type Draft = {
  ownerId: string;
  text: string;
  /** Made by the page for this scrap: however many times it arrives, it is written once. */
  sendKey: string;
  replyTo?: string;
  /** "adicionar foto": a photo already in the author's album of scraps. */
  photoId?: string;
};

export async function sendScrap({
  ownerId,
  text,
  sendKey,
  replyTo,
  photoId,
}: Draft): Promise<SendResult> {
  const { account } = await requirePerson();
  try {
    const { outcome } = await scraps().sendScrap({
      authorId: account.userId,
      ownerId,
      text,
      sendKey,
      replyTo,
      photoId,
    });
    if (outcome?.$case === 'scrap') return { sent: true };
    if (outcome?.$case === 'waitSeconds') return { waitSeconds: outcome.value };
    return { denial: denialOf(outcome?.value) };
  } catch (error) {
    if (couldWork(error)) return { tryAgain: true };
    if ((error as { code?: unknown }).code === status.INVALID_ARGUMENT) {
      return { denial: 'noProfile' };
    }
    throw error;
  }
}

/** The scrap as it would look, by the same code that will write it. */
export async function previewScrap(
  ownerId: string,
  text: string,
): Promise<{ html: string } | { denial: Denial } | { tryAgain: true }> {
  const { account } = await requirePerson();
  try {
    const { outcome } = await unlessInvalid(
      scraps().previewScrap({ authorId: account.userId, ownerId, text }),
      { outcome: undefined },
    );
    return outcome?.$case === 'html'
      ? { html: outcome.value }
      : { denial: denialOf(outcome?.value) };
  } catch (error) {
    if (couldWork(error)) return { tryAgain: true };
    throw error;
  }
}

/** "apagar" deletes one scrap; "excluir recados selecionados", every one checked. */
export async function deleteScraps(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const ownerId = read(form, 'owner');
  const only = read(form, 'only');
  const scrapIds = only ? [only] : readAll(form, 'scrap');
  if (scrapIds.length > 0) {
    await scraps()
      .deleteScraps({ userId: account.userId, ownerId, scrapIds })
      // An id that cannot be one: there is nothing to delete.
      .catch((error: unknown) => {
        if ((error as { code?: unknown }).code !== status.INVALID_ARGUMENT) throw error;
      });
  }
  redirect(
    backTo(read(form, 'back')) ?? scrapsLink(ownerId === account.userId ? undefined : ownerId),
  );
}

/**
 * "denunciar spam" (2008): the scraps checked on one's own page leave it at once for the folder
 * "spam", and go to the staff of Orkult.
 */
export async function reportSpam(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const scrapIds = readAll(form, 'scrap');
  const { reported } =
    scrapIds.length === 0
      ? { reported: 0 }
      : await scraps()
          .reportSpam({ ownerId: account.userId, scrapIds })
          .catch((error: unknown) => {
            if ((error as { code?: unknown }).code !== status.INVALID_ARGUMENT) throw error;
            return { reported: 0 };
          });
  redirect(scrapsLink(undefined, { spam: String(reported) }));
}

/** "excluir" in the folder "spam": gone for good. */
export async function deleteSpam(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const scrapIds = readAll(form, 'scrap');
  // The folder shows them all on one page, more than Recados takes at a time.
  for (let start = 0; start < scrapIds.length; start += MAX_SCRAPS_DELETED) {
    const some = scrapIds.slice(start, start + MAX_SCRAPS_DELETED);
    await unlessInvalid(
      scraps().deleteSpam({ ownerId: account.userId, scrapIds: some }),
      undefined,
    );
  }
  redirect(spamLink());
}

/** The scraps of one conversation, oldest first, for the box "Minha conversa com…". */
export async function readConversation(rootId: string): Promise<ScrapView[]> {
  const { account } = await requirePerson();
  const { scraps: found } = await scraps()
    .getConversation({ viewerId: account.userId, rootId })
    .catch((error: unknown) => {
      if ((error as { code?: unknown }).code === status.INVALID_ARGUMENT) return { scraps: [] };
      throw error;
    });
  return viewsOf(found, account.userId);
}

/** Back to the scrapbook the deletion was made from; never to another site. */
function backTo(back: string): string | undefined {
  return /^\/scraps(\?|$)/.test(back) ? back : undefined;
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
    case SendDenial.SEND_DENIAL_RICH_ONLY_FOR_FRIENDS:
      return 'richOnlyForFriends';
    case SendDenial.SEND_DENIAL_NO_PHOTO:
      return 'noPhoto';
    case SendDenial.SEND_DENIAL_NOT_ALLOWED:
      return 'notAllowed';
    default:
      return 'noProfile';
  }
}
