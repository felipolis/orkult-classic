'use server';

import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { type ContentFormState, failed, momentOf } from '../content-form.ts';
import { eventLink, eventsLink } from '../links.ts';

// Who joins, writes, votes or moderates is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer the service gives.

/** "criar evento", or its author changing one. */
export async function saveEvent(_: ContentFormState, form: FormData): Promise<ContentFormState> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const eventId = read(form, 'eid');
  const startsAt = momentOf(form, 'startsAt');
  if (startsAt === undefined) return { error: 'empty' };
  const fields = {
    authorId: account.userId,
    title: read(form, 'title'),
    description: read(form, 'description'),
    place: read(form, 'place'),
    startsAt,
  };
  const { outcome } = eventId
    ? await unlessInvalid(communities().editEvent({ eventId, ...fields }), { outcome: undefined })
    : await unlessInvalid(communities().createEvent({ communityId, ...fields }), {
        outcome: undefined,
      });
  if (!outcome || outcome.$case === 'denial') return failed(outcome);
  redirect(eventId ? eventLink(eventId) : eventsLink(communityId));
}

/** "visualizar": the details as the event would show them. */
export async function previewEvent(communityId: string, description: string): Promise<string> {
  const { account } = await requirePerson();
  const { html } = await unlessInvalid(
    communities().previewEvent({ communityId, viewerId: account.userId, description }),
    { html: '' },
  );
  return html;
}

export async function deleteEvent(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  await unlessInvalid(
    communities().deleteEvent({ eventId: read(form, 'event'), viewerId: account.userId }),
    undefined,
  );
  redirect(eventsLink(communityId));
}
