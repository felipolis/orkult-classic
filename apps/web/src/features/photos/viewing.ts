import 'server-only';
import { redirect } from 'next/navigation';
import { getAccount } from '@/features/account/session.ts';
import {
  type Person,
  profileSeenBy,
  relationBetween,
  requirePerson,
} from '@/features/people/person.ts';

/** The secret of a shared link: 32 random bytes in base64url. Anything else is no key. */
const KEY = /^[A-Za-z0-9_-]{43}$/;

/**
 * Who opens an album or a photo: the person signed in, or someone with the link of
 * "compartilhar álbum", who needs no account. Without either, the door.
 */
export async function whoViews(key: string | undefined) {
  const shareKey = key && KEY.test(key) ? key : undefined;
  if (!(await getAccount())) {
    if (!shareKey) redirect('/');
    return { shareKey };
  }
  const person = await requirePerson();
  return { person, viewerId: person.account.userId, shareKey };
}

/** The owner's column of the pages of a person, as the person signed in sees it. */
export async function ownerSeenBy(person: Person, ownerId: string) {
  const viewerId = person.account.userId;
  if (viewerId === ownerId) return { owner: person.profile, relation: undefined };
  const [owner, relation] = await Promise.all([
    profileSeenBy(ownerId, viewerId),
    relationBetween(viewerId, ownerId),
  ]);
  return owner && { owner, relation };
}
