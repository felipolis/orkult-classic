import 'server-only';
import type { Account } from '@orkult/contracts/accounts';
import type { Audience, Card, Profile } from '@orkult/contracts/profiles';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAccount } from '@/features/account/session.ts';
import { friends } from '@/server/friends.ts';
import { profiles } from '@/server/profiles.ts';

/** A profile with its card, as Perfil always sends it. */
export type FullProfile = Profile & { card: Card };

/** Someone signed in who has made a profile: everyone the pages of people are for. */
export type Person = { account: Account; profile: FullProfile };

/** The profile of whoever is signed in, as they see it. Asked once per page. */
export const getOwnProfile = cache(async (account: Account) => {
  const { profile } = await profiles().getProfile({
    ownerId: account.userId,
    viewerId: account.userId,
  });
  return withCard(profile);
});

/** Sends visitors to the door, and people without a profile to make one. */
export async function requirePerson(): Promise<Person> {
  const account = await getAccount();
  if (!account) redirect('/');
  const profile = await getOwnProfile(account);
  if (!profile) redirect('/profile/create');
  return { account, profile };
}

/** Perfil gives at most this many cards a call. */
const CARDS_PER_CALL = 100;

/** The cards of these people, in this order, leaving out whoever has no profile any more. */
export async function cardsOf(userIds: string[]): Promise<Card[]> {
  const calls = [];
  for (let start = 0; start < userIds.length; start += CARDS_PER_CALL) {
    const some = userIds.slice(start, start + CARDS_PER_CALL);
    calls.push(profiles().getCards({ userIds: some }));
  }
  return (await Promise.all(calls)).flatMap(({ cards }) => cards);
}

/** The profile of someone as the person signed in sees it, or nothing when there is none. */
export async function profileSeenBy(ownerId: string, viewerId: string, seenAs?: Audience) {
  const { profile } = await profiles().getProfile({ ownerId, viewerId, seenAs });
  return withCard(profile);
}

function withCard(profile: Profile | undefined): FullProfile | undefined {
  if (!profile) return undefined;
  if (!profile.card) throw new Error('Perfil sent a profile without its card');
  return { ...profile, card: profile.card };
}

/** How the person signed in stands with the owner of a page. */
export async function relationBetween(viewerId: string, ownerId: string) {
  return friends().getRelation({ viewerId, ownerId });
}

/** The newest friends of someone, for the box on the right, and how many they have. */
export async function friendsBoxOf(ownerId: string) {
  const { userIds, total } = await friends().friendsBox({ ownerId });
  return { cards: await cardsOf(userIds), total };
}
