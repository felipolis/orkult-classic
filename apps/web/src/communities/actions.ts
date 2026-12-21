'use server';

import {
  Access,
  ContentDenial,
  ContentPrivacy,
  type Draft,
  DraftDenial,
  JoinOutcome,
  PhotoDenial,
  RoleDenial,
  SectionMode,
  ValidateOutcome,
  ValidationDenial,
} from '@orkult/contracts/communities';
import { redirect } from 'next/navigation';
import { read, readAll } from '../forms/read.ts';
import { requirePerson } from '../people/person.ts';
import { communities } from '../server/communities.ts';
import { unlessInvalid } from '../server/connect.ts';
import {
  communitiesLink,
  communityLink,
  editCommunityLink,
  eventsLink,
  forumLink,
  membersLink,
  pollLink,
  pollsLink,
  requestsLink,
  topicLink,
  transfersLink,
  validateLink,
} from './links.ts';
import type { Note } from './notes.ts';

// Who joins, writes, votes or moderates is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer the service gives.

function noted(link: string, note: Note): string {
  return `${link}${link.includes('?') ? '&' : '?'}note=${note}`;
}

// The community itself.

export type CommunityFormState = {
  error?:
    | 'noName'
    | 'noDescription'
    | 'tooLong'
    | 'badDomain'
    | 'notOwner'
    | 'noProfile'
    | 'tooFast'
    | 'tooMany'
    | 'tooBig'
    | 'notAPhoto';
};

const DRAFT_ERRORS: Record<DraftDenial, CommunityFormState['error']> = {
  [DraftDenial.DRAFT_DENIAL_UNSPECIFIED]: 'noProfile',
  [DraftDenial.DRAFT_DENIAL_NO_NAME]: 'noName',
  [DraftDenial.DRAFT_DENIAL_NO_DESCRIPTION]: 'noDescription',
  [DraftDenial.DRAFT_DENIAL_TOO_LONG]: 'tooLong',
  [DraftDenial.DRAFT_DENIAL_BAD_DOMAIN]: 'badDomain',
  [DraftDenial.DRAFT_DENIAL_NOT_OWNER]: 'notOwner',
  [DraftDenial.DRAFT_DENIAL_NO_PROFILE]: 'noProfile',
  [DraftDenial.DRAFT_DENIAL_TOO_FAST]: 'tooFast',
  [DraftDenial.DRAFT_DENIAL_TOO_MANY_COMMUNITIES]: 'tooMany',
  [DraftDenial.UNRECOGNIZED]: 'noProfile',
};

const PHOTO_ERRORS: Record<PhotoDenial, CommunityFormState['error']> = {
  [PhotoDenial.PHOTO_DENIAL_UNSPECIFIED]: 'notAPhoto',
  [PhotoDenial.PHOTO_DENIAL_TOO_BIG]: 'tooBig',
  [PhotoDenial.PHOTO_DENIAL_NOT_A_PHOTO]: 'notAPhoto',
  [PhotoDenial.PHOTO_DENIAL_NOT_OWNER]: 'notOwner',
  [PhotoDenial.UNRECOGNIZED]: 'notAPhoto',
};

const ACCESSES: Record<string, Access> = {
  open: Access.ACCESS_OPEN,
  moderated: Access.ACCESS_MODERATED,
  validated: Access.ACCESS_VALIDATED,
};

const SECTION_MODES: Record<string, SectionMode> = {
  shown: SectionMode.SECTION_MODE_SHOWN,
  left: SectionMode.SECTION_MODE_LEFT_ONLY,
  off: SectionMode.SECTION_MODE_OFF,
};

function draftOf(form: FormData): Draft {
  const access = ACCESSES[read(form, 'access')] ?? Access.ACCESS_OPEN;
  const section = (name: string) =>
    SECTION_MODES[read(form, name)] ?? SectionMode.SECTION_MODE_SHOWN;
  return {
    name: read(form, 'name'),
    description: read(form, 'description'),
    category: read(form, 'category'),
    language: read(form, 'language'),
    country: read(form, 'country'),
    access,
    emailDomain: access === Access.ACCESS_VALIDATED ? read(form, 'domain') : '',
    content:
      read(form, 'content') === 'members'
        ? ContentPrivacy.CONTENT_PRIVACY_MEMBERS
        : ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    sections: { forum: section('forum'), polls: section('polls'), events: section('events') },
    news: read(form, 'news') === 'on',
    membersMessage: access === Access.ACCESS_MODERATED && read(form, 'membersMessage') === 'on',
  };
}

/** The photo chosen in the form, if any: what is not a file is no photo. */
async function photoOf(form: FormData): Promise<Buffer | undefined> {
  const file = form.get('photo');
  if (!(file instanceof File) || file.size === 0) return undefined;
  return Buffer.from(await file.arrayBuffer());
}

/**
 * "Criar comunidade" and "editar comunidade": the fields, then the photo when one was chosen.
 * A category, language or country off the lists is a forged form, refused as invalid.
 */
export async function saveCommunity(
  _: CommunityFormState,
  form: FormData,
): Promise<CommunityFormState> {
  const { account } = await requirePerson();
  const ownerId = account.userId;
  const communityId = read(form, 'cmm');
  const draft = draftOf(form);
  const { outcome } = communityId
    ? await unlessInvalid(communities().editCommunity({ ownerId, communityId, draft }), {
        outcome: undefined,
      })
    : await unlessInvalid(communities().createCommunity({ ownerId, draft }), {
        outcome: undefined,
      });
  if (!outcome || outcome.$case === 'denial') {
    return { error: outcome ? DRAFT_ERRORS[outcome.value] : 'notOwner' };
  }
  const saved = outcome.value.id;
  const image = await photoOf(form);
  if (image) {
    const photo = await unlessInvalid(
      communities().setPhoto({ ownerId, communityId: saved, image }),
      { outcome: undefined },
    );
    // The community is there already: a photo refused is said on its edit page.
    if (photo.outcome?.$case === 'denial') {
      redirect(`${editCommunityLink(saved)}&photo=${PHOTO_ERRORS[photo.outcome.value]}`);
    }
  }
  redirect(communityLink(saved));
}

export async function removeCommunityPhoto(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  await unlessInvalid(
    communities().setPhoto({ ownerId: account.userId, communityId, image: Buffer.alloc(0) }),
    undefined,
  );
  redirect(editCommunityLink(communityId));
}

export async function deleteCommunity(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  // The box the browser asks for, asked again here: nothing is deleted without it.
  if (read(form, 'sure') !== 'on') redirect(editCommunityLink(communityId));
  const { deleted } = await unlessInvalid(
    communities().deleteCommunity({ ownerId: account.userId, communityId }),
    { deleted: false },
  );
  redirect(deleted ? noted(communitiesLink(), 'deleted') : communityLink(communityId));
}

// Joining and leaving.

const JOIN_NOTES: Partial<Record<JoinOutcome, Note>> = {
  [JoinOutcome.JOIN_OUTCOME_JOINED]: 'joined',
  [JoinOutcome.JOIN_OUTCOME_REQUESTED]: 'requested',
  [JoinOutcome.JOIN_OUTCOME_TOO_MANY]: 'tooMany',
};

/** "participar": in at once, a request to the moderators, or the address of a validated one. */
export async function join(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { outcome } = await unlessInvalid(
    communities().join({ userId: account.userId, communityId }),
    { outcome: JoinOutcome.JOIN_OUTCOME_NO_COMMUNITY },
  );
  if (outcome === JoinOutcome.JOIN_OUTCOME_NEEDS_ADDRESS) redirect(validateLink(communityId));
  const note = JOIN_NOTES[outcome];
  redirect(note ? noted(communityLink(communityId), note) : communityLink(communityId));
}

export async function leave(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { left } = await unlessInvalid(
    communities().leave({ userId: account.userId, communityId }),
    { left: false },
  );
  // From one's list of communities, back to it.
  const back = read(form, 'back') === 'list' ? communitiesLink() : communityLink(communityId);
  redirect(left ? noted(back, 'left') : back);
}

export type ValidationFormState = {
  error?: 'wrongDomain' | 'alreadyMember' | 'tooMany' | 'notValidated';
  sentTo?: string;
};

const VALIDATION_ERRORS: Record<ValidationDenial, ValidationFormState['error']> = {
  [ValidationDenial.VALIDATION_DENIAL_UNSPECIFIED]: 'notValidated',
  [ValidationDenial.VALIDATION_DENIAL_WRONG_DOMAIN]: 'wrongDomain',
  [ValidationDenial.VALIDATION_DENIAL_NOT_VALIDATED]: 'notValidated',
  [ValidationDenial.VALIDATION_DENIAL_ALREADY_MEMBER]: 'alreadyMember',
  [ValidationDenial.VALIDATION_DENIAL_TOO_MANY]: 'tooMany',
  [ValidationDenial.UNRECOGNIZED]: 'notValidated',
};

/** The address at the community's domain, where the link to join goes. */
export async function askValidation(
  _: ValidationFormState,
  form: FormData,
): Promise<ValidationFormState> {
  const { account } = await requirePerson();
  const address = read(form, 'address').trim();
  const { outcome } = await unlessInvalid(
    communities().askValidation({
      userId: account.userId,
      communityId: read(form, 'cmm'),
      address,
    }),
    { outcome: undefined },
  );
  if (outcome?.$case === 'sent') return { sentTo: address };
  return { error: outcome ? VALIDATION_ERRORS[outcome.value] : 'wrongDomain' };
}

/** The link of the e-mail, confirmed with a click: whoever opens it must be signed in as who asked. */
export async function validate(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const answer = await unlessInvalid(
    communities().validate({ userId: account.userId, token: read(form, 't') }),
    { outcome: ValidateOutcome.VALIDATE_OUTCOME_INVALID, communityId: '' },
  );
  switch (answer.outcome) {
    case ValidateOutcome.VALIDATE_OUTCOME_JOINED:
      redirect(noted(communityLink(answer.communityId), 'joined'));
      break;
    case ValidateOutcome.VALIDATE_OUTCOME_TOO_MANY:
      redirect(noted(communitiesLink(), 'tooMany'));
      break;
    default:
      redirect('/community/validate?invalid=1');
  }
}

// Owner and moderators.

export async function answerJoinRequest(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { full } = await unlessInvalid(
    communities().answerJoinRequest({
      communityId,
      viewerId: account.userId,
      userId: read(form, 'uid'),
      accept: read(form, 'answer') === 'accept',
    }),
    { full: false },
  );
  redirect(full ? noted(requestsLink(communityId), 'full') : requestsLink(communityId));
}

const ROLE_NOTES: Record<RoleDenial, Note> = {
  [RoleDenial.ROLE_DENIAL_UNSPECIFIED]: 'notOwner',
  [RoleDenial.ROLE_DENIAL_NOT_OWNER]: 'notOwner',
  [RoleDenial.ROLE_DENIAL_NOT_MEMBER]: 'notMember',
  [RoleDenial.ROLE_DENIAL_TOO_MANY_MODERATORS]: 'tooManyModerators',
  [RoleDenial.UNRECOGNIZED]: 'notOwner',
};

/** "conceder" or "revogar privilégios de moderador", from the list of members. */
export async function setModerator(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { outcome } = await unlessInvalid(
    communities().setModerator({
      ownerId: account.userId,
      communityId,
      memberId: read(form, 'uid'),
      moderator: read(form, 'moderator') === 'grant',
    }),
    { outcome: undefined },
  );
  const back = membersLink(communityId, Number(read(form, 'page')) || undefined);
  redirect(outcome?.$case === 'denial' ? noted(back, ROLE_NOTES[outcome.value]) : back);
}

/** "transferir a comunidade" to a member, who accepts or refuses it from their home. */
export async function offerOwnership(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { outcome } = await unlessInvalid(
    communities().offerOwnership({
      ownerId: account.userId,
      communityId,
      toId: read(form, 'uid'),
    }),
    { outcome: undefined },
  );
  const back = membersLink(communityId, Number(read(form, 'page')) || undefined);
  redirect(noted(back, outcome?.$case === 'offered' ? 'offered' : 'notOwner'));
}

export async function answerOwnershipOffer(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const accept = read(form, 'answer') === 'accept';
  const { answered } = await unlessInvalid(
    communities().answerOwnershipOffer({ userId: account.userId, communityId, accept }),
    { answered: false },
  );
  redirect(answered && accept ? noted(communityLink(communityId), 'owner') : transfersLink);
}

/** A community whose owner left goes to the first member who asks. */
export async function claimOwnership(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { claimed } = await unlessInvalid(
    communities().claimOwnership({ userId: account.userId, communityId }),
    { claimed: false },
  );
  redirect(noted(communityLink(communityId), claimed ? 'owner' : 'notClaimed'));
}

// The forum, polls and events.

export type ContentError = 'notMember' | 'sectionOff' | 'empty' | 'tooLong' | 'tooFast' | 'gone';
export type ContentFormState = { error?: ContentError };

const CONTENT_ERRORS: Record<ContentDenial, ContentError> = {
  [ContentDenial.CONTENT_DENIAL_UNSPECIFIED]: 'gone',
  [ContentDenial.CONTENT_DENIAL_NO_COMMUNITY]: 'gone',
  [ContentDenial.CONTENT_DENIAL_NOT_MEMBER]: 'notMember',
  [ContentDenial.CONTENT_DENIAL_SECTION_OFF]: 'sectionOff',
  [ContentDenial.CONTENT_DENIAL_EMPTY]: 'empty',
  [ContentDenial.CONTENT_DENIAL_TOO_LONG]: 'tooLong',
  [ContentDenial.CONTENT_DENIAL_TOO_FAST]: 'tooFast',
  [ContentDenial.CONTENT_DENIAL_NOT_FOUND]: 'gone',
  [ContentDenial.UNRECOGNIZED]: 'gone',
};

function failed(outcome: { $case: 'denial'; value: ContentDenial } | undefined): ContentFormState {
  return { error: outcome ? CONTENT_ERRORS[outcome.value] : 'gone' };
}

export async function createTopic(_: ContentFormState, form: FormData): Promise<ContentFormState> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().createTopic({
      communityId: read(form, 'cmm'),
      authorId: account.userId,
      title: read(form, 'title'),
      body: read(form, 'body'),
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'created') return failed(outcome);
  redirect(topicLink(outcome.value.id));
}

/** "enviar mensagem": the answer goes to the end, and the page shows it there. */
export async function reply(_: ContentFormState, form: FormData): Promise<ContentFormState> {
  const { account } = await requirePerson();
  const topicId = read(form, 'tid');
  const { outcome } = await unlessInvalid(
    communities().reply({ topicId, authorId: account.userId, body: read(form, 'body') }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'posted') return failed(outcome);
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

/**
 * "denunciar spam" of a topic: any member but its author sends it to the staff of Orkult. The
 * topic stays until they decide.
 */
export async function reportTopicSpam(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const topicId = read(form, 'tid');
  const { reported } = await unlessInvalid(
    communities().reportTopic({ reporterId: account.userId, topicId }),
    { reported: false },
  );
  redirect(reported ? topicLink(topicId, 'reported') : topicLink(topicId));
}

/** The day and hour typed, as the time zone of the browser reads them; nothing when blank. */
function momentOf(form: FormData, field: string): number | undefined {
  const value = Number(read(form, field));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export async function createPoll(_: ContentFormState, form: FormData): Promise<ContentFormState> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().createPoll({
      communityId: read(form, 'cmm'),
      authorId: account.userId,
      question: read(form, 'question'),
      options: readAll(form, 'option'),
      endsAt: read(form, 'ends') === 'on' ? momentOf(form, 'endsAt') : undefined,
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'created') return failed(outcome);
  redirect(pollLink(outcome.value.id));
}

export async function vote(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const pollId = read(form, 'pid');
  const option = Number(read(form, 'option'));
  if (Number.isInteger(option) && option >= 0) {
    await unlessInvalid(communities().vote({ pollId, voterId: account.userId, option }), undefined);
  }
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

export async function createEvent(_: ContentFormState, form: FormData): Promise<ContentFormState> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const startsAt = momentOf(form, 'startsAt');
  if (startsAt === undefined) return { error: 'empty' };
  const { outcome } = await unlessInvalid(
    communities().createEvent({
      communityId,
      authorId: account.userId,
      title: read(form, 'title'),
      description: read(form, 'description'),
      place: read(form, 'place'),
      startsAt,
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'created') return failed(outcome);
  redirect(eventsLink(communityId));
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
