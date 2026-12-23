'use server';

import {
  Access,
  ContentDenial,
  ContentPrivacy,
  type Draft,
  DraftDenial,
  InviteDenial,
  JoinOutcome,
  PhotoDenial,
  RelatedDenial,
  Role,
  RoleDenial,
  SectionMode,
  ValidateOutcome,
  ValidationDenial,
} from '@orkult/contracts/communities';
import { ContentKind } from '@orkult/contracts/reports';
import { redirect } from 'next/navigation';
import { read, readAll } from '../forms/read.ts';
import { requirePerson } from '../people/person.ts';
import { communities } from '../server/communities.ts';
import { unlessInvalid } from '../server/connect.ts';
import {
  bannedLink,
  communitiesLink,
  communityLink,
  editCommunityLink,
  eventLink,
  eventsLink,
  forumLink,
  inviteLink,
  memberLink,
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
    newsKeywords: read(form, 'newsKeywords'),
    anonymousPosts: read(form, 'refuseAnonymous') !== 'on',
    htmlFormatting: read(form, 'htmlFormatting') === 'on',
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
  [JoinOutcome.JOIN_OUTCOME_BANNED]: 'bannedHere',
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
  error?: 'wrongDomain' | 'alreadyMember' | 'tooMany' | 'notValidated' | 'banned';
  sentTo?: string;
};

const VALIDATION_ERRORS: Record<ValidationDenial, ValidationFormState['error']> = {
  [ValidationDenial.VALIDATION_DENIAL_UNSPECIFIED]: 'notValidated',
  [ValidationDenial.VALIDATION_DENIAL_WRONG_DOMAIN]: 'wrongDomain',
  [ValidationDenial.VALIDATION_DENIAL_NOT_VALIDATED]: 'notValidated',
  [ValidationDenial.VALIDATION_DENIAL_ALREADY_MEMBER]: 'alreadyMember',
  [ValidationDenial.VALIDATION_DENIAL_TOO_MANY]: 'tooMany',
  [ValidationDenial.VALIDATION_DENIAL_BANNED]: 'banned',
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

/** "aceitar todos", "recusar todos", or yes or no beside one name (Help 16601, 2008). */
export async function answerJoinRequests(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { full } = await unlessInvalid(
    communities().answerJoinRequests({
      communityId,
      viewerId: account.userId,
      userIds: readAll(form, 'uid'),
      accept: read(form, 'answer') === 'accept',
    }),
    { full: 0 },
  );
  redirect(full ? noted(requestsLink(communityId), 'full') : requestsLink(communityId));
}

const ROLE_NOTES: Record<RoleDenial, Note> = {
  [RoleDenial.ROLE_DENIAL_UNSPECIFIED]: 'notOwner',
  [RoleDenial.ROLE_DENIAL_NOT_OWNER]: 'notOwner',
  [RoleDenial.ROLE_DENIAL_NOT_MEMBER]: 'notMember',
  [RoleDenial.ROLE_DENIAL_TOO_MANY_MODERATORS]: 'tooManyModerators',
  [RoleDenial.ROLE_DENIAL_TOO_MANY_CO_OWNERS]: 'tooManyCoOwners',
  [RoleDenial.UNRECOGNIZED]: 'notOwner',
};

const GIVEN_ROLES: Record<string, Role> = {
  member: Role.ROLE_MEMBER,
  moderator: Role.ROLE_MODERATOR,
  coOwner: Role.ROLE_CO_OWNER,
};

/** "conceder" or "revogar privilégios de moderador", and the same for a co-owner. */
export async function setRole(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const memberId = read(form, 'uid');
  const { outcome } = await unlessInvalid(
    communities().setRole({
      viewerId: account.userId,
      communityId,
      memberId,
      role: GIVEN_ROLES[read(form, 'role')] ?? Role.ROLE_UNSPECIFIED,
    }),
    { outcome: undefined },
  );
  redirect(
    noted(
      memberLink(communityId, memberId),
      outcome?.$case === 'done' ? 'roleChanged' : ROLE_NOTES[outcome?.value ?? 0],
    ),
  );
}

/** What the page behind the icon does about someone, and what it says once done. */
const MANAGING = {
  remove: { call: 'removeMember', note: 'removed' },
  ban: { call: 'banMember', note: 'banned' },
  unban: { call: 'unbanMember', note: 'unbanned' },
  deletePosts: { call: 'deletePostsBy', note: 'postsDeleted' },
} as const;

export async function manageMember(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const memberId = read(form, 'uid');
  const act = read(form, 'act');
  const back = read(form, 'back') === 'banned' ? bannedLink(communityId) : undefined;
  if (!Object.hasOwn(MANAGING, act)) redirect(membersLink(communityId));
  const { call, note } = MANAGING[act as keyof typeof MANAGING];
  const { done } = await unlessInvalid(
    communities()[call]({ communityId, viewerId: account.userId, memberId }),
    { done: false },
  );
  redirect(noted(back ?? memberLink(communityId, memberId), done ? note : 'notAllowed'));
}

/** "excluir mensagens anônimas": asked first by the browser, for it is for good. */
export async function deleteAnonymousPosts(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { done } = await unlessInvalid(
    communities().deleteAnonymousPosts({ ownerId: account.userId, communityId }),
    { done: false },
  );
  redirect(
    done ? noted(editCommunityLink(communityId), 'anonymousDeleted') : communityLink(communityId),
  );
}

/** "convidar amigos": each hears of it by e-mail or message, as they chose. */
export async function inviteFriends(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { outcome } = await unlessInvalid(
    communities().inviteFriends({
      communityId,
      inviterId: account.userId,
      friendIds: readAll(form, 'friend'),
    }),
    { outcome: undefined },
  );
  if (outcome?.$case === 'invited' && outcome.value > 0) {
    redirect(noted(communityLink(communityId), 'invited'));
  }
  const tooFast =
    outcome?.$case === 'denial' && outcome.value === InviteDenial.INVITE_DENIAL_TOO_FAST;
  redirect(noted(inviteLink(communityId), tooFast ? 'invitedTooFast' : 'nobodyInvited'));
}

const RELATED_NOTES: Record<RelatedDenial, Note> = {
  [RelatedDenial.RELATED_DENIAL_UNSPECIFIED]: 'notOwner',
  [RelatedDenial.RELATED_DENIAL_NOT_OWNER]: 'notOwner',
  [RelatedDenial.RELATED_DENIAL_NOT_FOUND]: 'relatedGone',
  [RelatedDenial.RELATED_DENIAL_FULL]: 'relatedFull',
  [RelatedDenial.UNRECOGNIZED]: 'notOwner',
};

export async function addRelated(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const { outcome } = await unlessInvalid(
    communities().addRelated({
      ownerId: account.userId,
      communityId,
      relatedId: read(form, 'related'),
    }),
    { outcome: undefined },
  );
  const back = communityLink(communityId);
  redirect(outcome?.$case === 'denial' ? noted(back, RELATED_NOTES[outcome.value]) : back);
}

export async function removeRelated(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  await unlessInvalid(
    communities().removeRelated({
      ownerId: account.userId,
      communityId,
      relatedId: read(form, 'related'),
    }),
    undefined,
  );
  redirect(communityLink(communityId));
}

/** "transferir a comunidade" to a member, who accepts or refuses it from their home. */
export async function offerOwnership(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const communityId = read(form, 'cmm');
  const toId = read(form, 'uid');
  const { outcome } = await unlessInvalid(
    communities().offerOwnership({
      ownerId: account.userId,
      communityId,
      toId,
    }),
    { outcome: undefined },
  );
  const back = memberLink(communityId, toId);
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

type ContentError = 'notMember' | 'sectionOff' | 'empty' | 'tooLong' | 'tooFast' | 'gone';
/** What a form of the forum, polls or events says after it is sent; some have a problem of their own. */
type ContentFormState<Own extends string = never> = { error?: ContentError | Own };

const CONTENT_ERRORS: Partial<Record<ContentDenial, ContentError>> = {
  [ContentDenial.CONTENT_DENIAL_NOT_MEMBER]: 'notMember',
  [ContentDenial.CONTENT_DENIAL_SECTION_OFF]: 'sectionOff',
  [ContentDenial.CONTENT_DENIAL_EMPTY]: 'empty',
  [ContentDenial.CONTENT_DENIAL_TOO_LONG]: 'tooLong',
  [ContentDenial.CONTENT_DENIAL_TOO_FAST]: 'tooFast',
};

type Denied = { $case: 'denial'; value: ContentDenial } | undefined;

function failed(outcome: Denied): ContentFormState {
  return { error: (outcome && CONTENT_ERRORS[outcome.value]) ?? 'gone' };
}

/** The same, of a text that may go without a name. */
function failedPost(outcome: Denied): ContentFormState<'notAnonymous'> {
  return outcome?.value === ContentDenial.CONTENT_DENIAL_NOT_ANONYMOUS
    ? { error: 'notAnonymous' }
    : failed(outcome);
}

export async function createTopic(
  _: ContentFormState<'notAnonymous'>,
  form: FormData,
): Promise<ContentFormState<'notAnonymous'>> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().createTopic({
      communityId: read(form, 'cmm'),
      authorId: account.userId,
      title: read(form, 'title'),
      body: read(form, 'body'),
      anonymous: read(form, 'anonymous') === 'on',
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'created') return failedPost(outcome);
  redirect(topicLink(outcome.value.id));
}

/** "enviar mensagem": the answer goes to the end, and the page shows it there. */
export async function reply(
  _: ContentFormState<'notAnonymous'>,
  form: FormData,
): Promise<ContentFormState<'notAnonymous'>> {
  const { account } = await requirePerson();
  const topicId = read(form, 'tid');
  const { outcome } = await unlessInvalid(
    communities().reply({
      topicId,
      authorId: account.userId,
      body: read(form, 'body'),
      anonymous: read(form, 'anonymous') === 'on',
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'posted') return failedPost(outcome);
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

/** Each kind that may be reported as spam: where its list is, and its own page. */
const SPAM = {
  topic: { kind: ContentKind.CONTENT_KIND_TOPIC, list: forumLink, page: topicLink },
  poll: { kind: ContentKind.CONTENT_KIND_POLL, list: pollsLink, page: pollLink },
  event: { kind: ContentKind.CONTENT_KIND_COMMUNITY_EVENT, list: eventsLink, page: eventLink },
} as const;

/**
 * "denunciar spam" of one or many topics, polls or events: they go to the staff of Orkult. From
 * the owner or a moderator, they leave the community at once (Help 16609, 2008).
 */
export async function reportSpam(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const name = read(form, 'kind');
  if (!Object.hasOwn(SPAM, name)) redirect(communitiesLink());
  const { kind, list, page } = SPAM[name as keyof typeof SPAM];
  const ids = readAll(form, 'id');
  const { reported, removed } = await unlessInvalid(
    communities().reportSpam({ reporterId: account.userId, kind, ids }),
    { reported: 0, removed: 0 },
  );
  const [only] = ids;
  // From its own page, back to it, unless it is gone.
  const back =
    read(form, 'from') === 'page' && only && removed === 0 ? page(only) : list(read(form, 'cmm'));
  redirect(reported ? noted(back, removed ? 'spamRemoved' : 'spamReported') : back);
}

/** The day and hour typed, as the time zone of the browser reads them; nothing when blank. */
function momentOf(form: FormData, field: string): number | undefined {
  const value = Number(read(form, field));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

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
