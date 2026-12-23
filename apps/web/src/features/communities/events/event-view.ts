import 'server-only';
import type { EventView } from '@orkult/contracts/communities';
import { cache } from 'react';
import { requirePerson } from '@/features/people/person.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { type CommunityView, communityView } from '../community.ts';

type FoundEvent = EventView & { event: NonNullable<EventView['event']>; view: CommunityView };

/** The event an address names and its community, as whoever is signed in sees them, or why not. */
export const eventOf = cache(async (eventId: string | undefined) => {
  const person = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().getEvent({ eventId: eventId ?? '', viewerId: person.account.userId }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'event') return { denial: outcome?.value, person };
  const { event } = outcome.value;
  const view = event && (await communityView(event.communityId));
  if (!view) return { denial: undefined, person };
  return { found: { ...outcome.value, event, view } satisfies FoundEvent, person };
});
