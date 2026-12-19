import 'server-only';
import { Audience } from '@orkult/contracts/profiles';
import { cache } from 'react';
import { unlessInvalid } from '../server/connect.ts';
import { profileSeenBy, requirePerson } from './person.ts';

/**
 * The person signed in, and whose page an address with ?uid= is about: themselves when it has
 * none. An id that cannot be one, or someone without a profile, is a page that does not exist.
 * The owner may ask to see their own profile as others do (?seenAs=); "só eu" shows everything.
 */
export const pageOwner = cache(async (uid: string | undefined, asked?: string) => {
  const person = await requirePerson();
  const viewerId = person.account.userId;
  const own = uid === undefined || uid === viewerId;
  const seenAs = own ? audienceOf(asked) : Audience.AUDIENCE_ONLY_ME;
  if (own && seenAs === Audience.AUDIENCE_ONLY_ME) {
    return { person, owner: person.profile, own, seenAs };
  }
  const owner = await unlessInvalid(
    profileSeenBy(uid ?? viewerId, viewerId, own ? seenAs : undefined),
    undefined,
  );
  return owner && { person, owner, own, seenAs };
});

function audienceOf(asked: string | undefined): Audience {
  const audience = Number(asked);
  return Object.values(Audience).includes(audience) && audience > Audience.AUDIENCE_UNSPECIFIED
    ? audience
    : Audience.AUDIENCE_ONLY_ME;
}
