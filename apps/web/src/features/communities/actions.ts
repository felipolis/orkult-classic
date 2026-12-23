'use server';

import {
  Access,
  ContentPrivacy,
  type Draft,
  DraftDenial,
  PhotoDenial,
  RelatedDenial,
  SectionMode,
} from '@orkult/contracts/communities';
import { ContentKind } from '@orkult/contracts/reports';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import {
  communitiesLink,
  communityLink,
  editCommunityLink,
  eventLink,
  eventsLink,
  forumLink,
  pollLink,
  pollsLink,
  topicLink,
} from './links.ts';
import { type Note, noted } from './notes.ts';

// Who joins, writes, votes or moderates is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer the service gives.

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
