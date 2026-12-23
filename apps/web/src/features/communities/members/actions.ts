'use server';

import {
  InviteDenial,
  JoinOutcome,
  Role,
  RoleDenial,
  ValidateOutcome,
  ValidationDenial,
} from '@orkult/contracts/communities';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import {
  bannedLink,
  communitiesLink,
  communityLink,
  inviteLink,
  memberLink,
  membersLink,
  requestsLink,
  transfersLink,
  validateLink,
} from '../links.ts';
import { type Note, noted } from '../notes.ts';

// Who joins, writes, votes or moderates is always whoever is signed in, never someone the form
// names. A forged id reads as the strictest answer the service gives.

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
