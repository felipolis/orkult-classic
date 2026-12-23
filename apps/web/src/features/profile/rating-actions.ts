'use server';

import type { Given } from '@orkult/contracts/profiles';
import { requirePerson } from '@/features/people/person.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { profiles } from '@/server/profiles.ts';

// Who rates is always whoever is signed in; the page names only the friend.

/** What a friend was given: false when Perfil refused it (no longer friends, or a bad value). */
export async function setFan(friendId: string, fan: boolean): Promise<boolean> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    profiles().setFan({ fanId: account.userId, idolId: friendId, fan }),
    { outcome: undefined },
  );
  return outcome?.$case === 'set';
}

export async function rate(
  friendId: string,
  given: Pick<Given, 'trusty' | 'cool' | 'sexy'>,
): Promise<boolean> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    profiles().rate({ raterId: account.userId, ratedId: friendId, ...given }),
    { outcome: undefined },
  );
  return outcome?.$case === 'rated';
}
