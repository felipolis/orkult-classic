'use server';

import { DraftDenial, type EventDraft, GuestAnswer, Privacy } from '@orkult/contracts/events';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { events } from '@/server/events.ts';
import { editEventLink, eventLink } from './links.ts';

// The owner, the guest or whoever joins is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer Eventos gives.

export type EventFormState = {
  error?:
    | 'noTitle'
    | 'tooLong'
    | 'badDate'
    | 'past'
    | 'tooMany'
    | 'tooManyChanges'
    | 'tooManyGuests'
    | 'refused';
};

const DRAFT_ERRORS: Record<DraftDenial, EventFormState['error']> = {
  [DraftDenial.DRAFT_DENIAL_UNSPECIFIED]: 'refused',
  [DraftDenial.DRAFT_DENIAL_NO_TITLE]: 'noTitle',
  [DraftDenial.DRAFT_DENIAL_TOO_LONG]: 'tooLong',
  [DraftDenial.DRAFT_DENIAL_BAD_DATE]: 'badDate',
  [DraftDenial.DRAFT_DENIAL_PAST]: 'past',
  [DraftDenial.DRAFT_DENIAL_TOO_MANY]: 'tooMany',
  [DraftDenial.DRAFT_DENIAL_TOO_MANY_CHANGES]: 'tooManyChanges',
  [DraftDenial.UNRECOGNIZED]: 'refused',
};

const PRIVACIES: Record<string, Privacy> = {
  open: Privacy.PRIVACY_OPEN,
  public: Privacy.PRIVACY_PUBLIC,
  private: Privacy.PRIVACY_PRIVATE,
};

function draftOf(form: FormData): EventDraft {
  return {
    title: read(form, 'title'),
    privacy: PRIVACIES[read(form, 'privacy')] ?? Privacy.PRIVACY_OPEN,
    date: read(form, 'date'),
    time: read(form, 'time'),
    timeZone: read(form, 'timeZone'),
    address: read(form, 'address'),
    details: read(form, 'details'),
  };
}

/** "criar evento": the event and, at once, the friends chosen as guests. */
export async function createEvent(_: EventFormState, form: FormData): Promise<EventFormState> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    events().createEvent({
      ownerId: account.userId,
      draft: draftOf(form),
      guestIds: readAll(form, 'guest'),
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'eventId') {
    return { error: outcome ? DRAFT_ERRORS[outcome.value] : 'refused' };
  }
  redirect(eventLink(outcome.value));
}

/** "salvar" on the page that edits an event: what it is, and any friend newly chosen. */
export async function editEvent(_: EventFormState, form: FormData): Promise<EventFormState> {
  const { account } = await requirePerson();
  const eventId = read(form, 'id');
  const edited = await unlessInvalid(
    events().editEvent({ ownerId: account.userId, eventId, draft: draftOf(form) }),
    { denial: undefined, refused: true },
  );
  if (edited.refused) return { error: 'refused' };
  if (edited.denial !== undefined) return { error: DRAFT_ERRORS[edited.denial] };
  const guestIds = readAll(form, 'guest');
  if (guestIds.length > 0) {
    const invited = await unlessInvalid(
      events().inviteGuests({ ownerId: account.userId, eventId, userIds: guestIds }),
      { invitedIds: [], refused: true, tooMany: false },
    );
    if (invited.tooMany) return { error: 'tooManyGuests' };
  }
  redirect(eventLink(eventId));
}

/** "cancelar evento": only its owner; the event stays, marked as cancelled. */
export async function cancelEvent(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const eventId = read(form, 'id');
  if (read(form, 'sure') !== 'on') redirect(editEventLink(eventId));
  await unlessInvalid(events().cancelEvent({ ownerId: account.userId, eventId }), undefined);
  redirect(eventLink(eventId));
}

const ANSWERS: Record<string, GuestAnswer> = {
  yes: GuestAnswer.GUEST_ANSWER_YES,
  maybe: GuestAnswer.GUEST_ANSWER_MAYBE,
  no: GuestAnswer.GUEST_ANSWER_NO,
};

/** "sim", "talvez" or "não", from a guest. */
export async function answerEvent(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const eventId = read(form, 'id');
  const answer = ANSWERS[read(form, 'answer')];
  if (answer) {
    await unlessInvalid(events().answer({ userId: account.userId, eventId, answer }), undefined);
  }
  redirect(eventLink(eventId));
}

/** "participar" in an open event. */
export async function joinEvent(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const eventId = read(form, 'id');
  await unlessInvalid(events().join({ userId: account.userId, eventId }), undefined);
  redirect(eventLink(eventId));
}
