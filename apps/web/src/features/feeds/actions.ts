'use server';

import { Audience, FeedDenial } from '@orkult/contracts/profiles';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { profiles } from '@/server/profiles.ts';

// Whose feeds change is always whoever is signed in, never someone the form names.

export type AddFeedState = {
  error?: 'invalidUrl' | 'noContent' | 'unreachable' | 'tooMany' | 'alreadyAdded' | 'tooManyTries';
  url?: string;
};

/** A denial this site does not know yet reads as the plainest one. */
const ERRORS: Partial<Record<FeedDenial, AddFeedState['error']>> = {
  [FeedDenial.FEED_DENIAL_INVALID_URL]: 'invalidUrl',
  [FeedDenial.FEED_DENIAL_NO_CONTENT]: 'noContent',
  [FeedDenial.FEED_DENIAL_UNREACHABLE]: 'unreachable',
  [FeedDenial.FEED_DENIAL_TOO_MANY]: 'tooMany',
  [FeedDenial.FEED_DENIAL_ALREADY_ADDED]: 'alreadyAdded',
  [FeedDenial.FEED_DENIAL_TOO_MANY_TRIES]: 'tooManyTries',
};

export async function addFeed(_: AddFeedState, form: FormData): Promise<AddFeedState> {
  const { account } = await requirePerson();
  const url = read(form, 'url');
  const { outcome } = await profiles().addFeed({ userId: account.userId, url });
  if (outcome?.$case === 'denial') return { error: ERRORS[outcome.value] ?? 'invalidUrl', url };
  redirect('/feeds');
}

export async function removeFeed(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  // A forged id removes nothing, as one of someone else's does.
  await unlessInvalid(
    profiles().removeFeed({ userId: account.userId, feedId: read(form, 'feed') }),
    undefined,
  );
  redirect('/feeds');
}

const AUDIENCES = [
  Audience.AUDIENCE_FRIENDS,
  Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
  Audience.AUDIENCE_EVERYONE,
];

export async function setFeedsAudience(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const audience = AUDIENCES.find((each) => String(each) === read(form, 'audience'));
  if (audience !== undefined) {
    await profiles().setFeedsAudience({ userId: account.userId, audience });
  }
  redirect('/feeds?saved');
}
