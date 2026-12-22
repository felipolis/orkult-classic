'use server';

import { AnswerOutcome, GroupDenial, RequestOutcome } from '@orkult/contracts/friends';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { read, readAll } from '../forms/read.ts';
import { unlessInvalid } from '../server/connect.ts';
import { friends } from '../server/friends.ts';
import { profileLink } from './names.ts';
import { requirePerson } from './person.ts';

// Who acts is always whoever is signed in, never someone the form names.

/** What a form about friends shows after it is sent. */
export type FriendsFormState = { error?: FriendsFormError; done?: boolean };
type FriendsFormError =
  | 'tooManyFriends'
  | 'youIgnore'
  | 'tooManyGroups'
  | 'nameTaken'
  | 'invalid'
  | 'tooManyInvitations'
  | 'tooManyToday';

export async function requestFriendship(
  _: FriendsFormState,
  form: FormData,
): Promise<FriendsFormState> {
  const { account } = await requirePerson();
  const toUserId = read(form, 'uid');
  const request = { fromUserId: account.userId, toUserId, message: read(form, 'message') };
  const result = await orInvalid(async () => {
    const { outcome } = await friends().requestFriendship(request);
    switch (outcome) {
      case RequestOutcome.REQUEST_OUTCOME_TOO_MANY_FRIENDS:
        return { error: 'tooManyFriends' } as const;
      case RequestOutcome.REQUEST_OUTCOME_YOU_IGNORE:
        return { error: 'youIgnore' } as const;
      case RequestOutcome.REQUEST_OUTCOME_TOO_MANY_TODAY:
        return { error: 'tooManyToday' } as const;
      default:
        return { done: true };
    }
  });
  if (result.done) redirect(profileLink(toUserId));
  return result;
}

export async function answerRequest(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const outcome = await orNothing(async () => {
    const answer = {
      userId: account.userId,
      fromUserId: read(form, 'uid'),
      accept: read(form, 'accept') === 'yes',
      groupIds: readAll(form, 'group'),
    };
    return (await friends().answerRequest(answer)).outcome;
  });
  const full = outcome === AnswerOutcome.ANSWER_OUTCOME_TOO_MANY_FRIENDS;
  redirect(full ? '/home?full' : '/home');
}

export async function removeFriend(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await orNothing(() =>
    friends().removeFriend({ userId: account.userId, friendId: read(form, 'uid') }),
  );
  redirect(read(form, 'back') === 'profile' ? profileLink(read(form, 'uid')) : '/friends');
}

export async function ignore(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const ignoredId = read(form, 'uid');
  await orNothing(() => friends().ignore({ userId: account.userId, ignoredId }));
  redirect(profileLink(ignoredId));
}

export async function stopIgnoring(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await orNothing(() =>
    friends().stopIgnoring({ userId: account.userId, ignoredId: read(form, 'uid') }),
  );
  redirect(read(form, 'back') === 'profile' ? profileLink(read(form, 'uid')) : '/lists');
}

export async function setFriendGroups(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const friendId = read(form, 'uid');
  await orNothing(() =>
    friends().setFriendGroups({
      ownerId: account.userId,
      friendId,
      groupIds: readAll(form, 'group'),
    }),
  );
  redirect(`/friends?page=${Number(read(form, 'page')) || 1}`);
}

export async function createGroup(_: FriendsFormState, form: FormData): Promise<FriendsFormState> {
  const { account } = await requirePerson();
  const request = { ownerId: account.userId, name: read(form, 'name') };
  return orInvalid(async () => {
    const { outcome } = await friends().createGroup(request);
    if (outcome?.$case === 'denial') return { error: groupError(outcome.value) };
    revalidatePath('/friends/groups');
    return { done: true };
  });
}

export async function renameGroup(_: FriendsFormState, form: FormData): Promise<FriendsFormState> {
  const { account } = await requirePerson();
  const request = {
    ownerId: account.userId,
    groupId: read(form, 'group'),
    name: read(form, 'name'),
  };
  // Saved as it was: a starter group keeps its name in every language.
  if (request.name.trim() === read(form, 'current')) return { done: true };
  return orInvalid(async () => {
    const { denial } = await friends().renameGroup(request);
    if (denial !== undefined) return { error: groupError(denial) };
    revalidatePath('/friends/groups');
    return { done: true };
  });
}

export async function deleteGroup(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await orNothing(() =>
    friends().deleteGroup({ ownerId: account.userId, groupId: read(form, 'group') }),
  );
  redirect('/friends/groups');
}

export async function invite(_: FriendsFormState, form: FormData): Promise<FriendsFormState> {
  const { account } = await requirePerson();
  const request = {
    userId: account.userId,
    email: read(form, 'email'),
    language: await getLocale(),
  };
  return orInvalid(async () => {
    const { sent } = await friends().invite(request);
    return sent ? { done: true } : { error: 'tooManyInvitations' };
  });
}

function groupError(denial: GroupDenial): FriendsFormError {
  switch (denial) {
    case GroupDenial.GROUP_DENIAL_TOO_MANY_GROUPS:
      return 'tooManyGroups';
    case GroupDenial.GROUP_DENIAL_NAME_TAKEN:
      return 'nameTaken';
    default:
      return 'invalid';
  }
}

/** Amigos refuses what breaks the rules, such as a message too long: the form says so. */
function orInvalid(send: () => Promise<FriendsFormState>): Promise<FriendsFormState> {
  return unlessInvalid(send(), { error: 'invalid' as const });
}

/** For links and buttons with nothing typed: a forged one changes nothing, and says nothing. */
function orNothing<Result>(send: () => Promise<Result>): Promise<Result | undefined> {
  return unlessInvalid(send(), undefined);
}
