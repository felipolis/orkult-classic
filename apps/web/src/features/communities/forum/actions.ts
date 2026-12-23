'use server';

import { ContentDenial } from '@orkult/contracts/communities';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { type ContentFormState, type Denied, failed } from '../content-form.ts';
import { communityLink, editCommunityLink, forumLink, topicLink } from '../links.ts';
import { noted } from '../notes.ts';

// Who joins, writes, votes or moderates is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer the service gives.

/** The same, of a text that may go without a name. */
function failedPost(outcome: Denied): ContentFormState<'notAnonymous'> {
  return outcome?.value === ContentDenial.CONTENT_DENIAL_NOT_ANONYMOUS
    ? { error: 'notAnonymous' }
    : failed(outcome);
}

export async function createTopic(
  _: ContentFormState<'notAnonymous'>,
  form: FormData,
): Promise<ContentFormState<'notAnonymous'>> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().createTopic({
      communityId: read(form, 'cmm'),
      authorId: account.userId,
      title: read(form, 'title'),
      body: read(form, 'body'),
      anonymous: read(form, 'anonymous') === 'on',
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'created') return failedPost(outcome);
  redirect(topicLink(outcome.value.id));
}

/** "enviar mensagem": the answer goes to the end, and the page shows it there. */
export async function reply(
  _: ContentFormState<'notAnonymous'>,
  form: FormData,
): Promise<ContentFormState<'notAnonymous'>> {
  const { account } = await requirePerson();
  const topicId = read(form, 'tid');
  const { outcome } = await unlessInvalid(
    communities().reply({
      topicId,
      authorId: account.userId,
      body: read(form, 'body'),
      anonymous: read(form, 'anonymous') === 'on',
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'posted') return failedPost(outcome);
  redirect(topicLink(topicId, 'last'));
}

export async function deletePost(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const topicId = read(form, 'tid');
  await unlessInvalid(
    communities().deletePost({ topicId, postId: read(form, 'post'), viewerId: account.userId }),
    undefined,
  );
  redirect(topicLink(topicId));
}

export async function deleteTopic(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const topicId = read(form, 'tid');
  const { deleted, communityId } = await unlessInvalid(
    communities().deleteTopic({ topicId, viewerId: account.userId }),
    { deleted: false, communityId: '' },
  );
  redirect(deleted ? forumLink(communityId) : topicLink(topicId));
}

/** "excluir mensagens anônimas": asked first by the browser, for it is for good. */
export async function deleteAnonymousPosts(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { done } = await unlessInvalid(
    communities().deleteAnonymousPosts({ ownerId: account.userId, communityId }),
    { done: false },
  );
  redirect(
    done ? noted(editCommunityLink(communityId), 'anonymousDeleted') : communityLink(communityId),
  );
}
