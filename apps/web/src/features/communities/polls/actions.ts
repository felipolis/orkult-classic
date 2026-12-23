'use server';

import { ContentDenial } from '@orkult/contracts/communities';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { type ContentFormState, failed, momentOf } from '../content-form.ts';
import { pollLink, pollsLink } from '../links.ts';

// Who joins, writes, votes or moderates is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer the service gives.

/** An image the browser made small, sent as a data address; anything else is none. */
function imageOf(address: string | undefined): Buffer {
  const [, bytes = ''] = /^data:image\/jpeg;base64,([\w+/=]+)$/.exec(address ?? '') ?? [];
  return Buffer.from(bytes, 'base64');
}

export async function createPoll(
  _: ContentFormState<'badImage'>,
  form: FormData,
): Promise<ContentFormState<'badImage'>> {
  const { account } = await requirePerson();
  const images = readAll(form, 'image');
  const { outcome } = await unlessInvalid(
    communities().createPoll({
      communityId: read(form, 'cmm'),
      authorId: account.userId,
      question: read(form, 'question'),
      description: read(form, 'description'),
      options: readAll(form, 'option').map((text, index) => ({
        text,
        image: imageOf(images[index]),
      })),
      endsAt: read(form, 'ends') === 'on' ? momentOf(form, 'endsAt') : undefined,
      multiple: read(form, 'multiple') === 'on',
      openToAll: read(form, 'voters') === 'anyone',
    }),
    { outcome: undefined },
  );
  if (outcome?.value === ContentDenial.CONTENT_DENIAL_BAD_IMAGE) return { error: 'badImage' };
  if (outcome?.$case !== 'created') return failed(outcome);
  redirect(pollLink(outcome.value.id));
}

export async function vote(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const pollId = read(form, 'pid');
  const options = readAll(form, 'option')
    .map(Number)
    .filter((option) => Number.isInteger(option) && option >= 0);
  await unlessInvalid(
    communities().vote({
      pollId,
      voterId: account.userId,
      options,
      visible: read(form, 'visible') === 'on',
    }),
    undefined,
  );
  redirect(pollLink(pollId));
}

/** "publicar novo comentário" under a poll. */
export async function commentPoll(_: ContentFormState, form: FormData): Promise<ContentFormState> {
  const { account } = await requirePerson();
  const pollId = read(form, 'pid');
  const { outcome } = await unlessInvalid(
    communities().commentPoll({ pollId, authorId: account.userId, body: read(form, 'body') }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'commented') return failed(outcome);
  redirect(pollLink(pollId));
}

export async function deletePollComment(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const pollId = read(form, 'pid');
  await unlessInvalid(
    communities().deletePollComment({
      pollId,
      commentId: read(form, 'comment'),
      viewerId: account.userId,
    }),
    undefined,
  );
  redirect(pollLink(pollId));
}

export async function deletePoll(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const pollId = read(form, 'pid');
  const { deleted, communityId } = await unlessInvalid(
    communities().deletePoll({ pollId, viewerId: account.userId }),
    { deleted: false, communityId: '' },
  );
  redirect(deleted ? pollsLink(communityId) : pollLink(pollId));
}
