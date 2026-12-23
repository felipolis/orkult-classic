'use server';

import { MAX_EMAIL_LENGTH } from '@orkult/contracts/account-rules';
import { KnowsEmailAnswer } from '@orkult/contracts/accounts';
import { AnswerOutcome, GroupDenial, RequestOutcome } from '@orkult/contracts/friends';
import { INVITATIONS_PER_DAY } from '@orkult/contracts/people-rules';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { friendsLink, listsLink } from '@/features/people/links.ts';
import { profileLink } from '@/features/people/names.ts';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { accounts } from '@/server/accounts.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { friends } from '@/server/friends.ts';

// Who acts is always whoever is signed in, never someone the form names.

/** What a form about friends shows after it is sent. */
type FormState<Problem extends string> = { error?: Problem | 'invalid'; done?: boolean };
type RequestError =
  'tooManyFriends' | 'youIgnore' | 'tooManyToday' | 'needsEmail' | 'wrongEmail' | 'tooManyEmails';
type GroupError = 'tooManyGroups' | 'nameTaken';

export async function requestFriendship(
  _: FormState<RequestError>,
  form: FormData,
): Promise<FormState<RequestError>> {
  const { account } = await requirePerson();
  const toUserId = read(form, 'uid');
  const email = read(form, 'email').trim();
  const result = await orInvalid(async () => {
    const ask = async (knowsEmail: boolean) =>
      (
        await friends().requestFriendship({
          fromUserId: account.userId,
          toUserId,
          message: read(form, 'message'),
          knowsEmail,
        })
      ).outcome;
    let outcome = await ask(false);
    // Only then is the address looked at: nobody learns the address of who asks for none.
    if (outcome === RequestOutcome.REQUEST_OUTCOME_NEEDS_EMAIL && email) {
      const wrong = await emailError(account.userId, toUserId, email);
      if (wrong) return { error: wrong };
      outcome = await ask(true);
    }
    switch (outcome) {
      case RequestOutcome.REQUEST_OUTCOME_TOO_MANY_FRIENDS:
        return { error: 'tooManyFriends' } as const;
      case RequestOutcome.REQUEST_OUTCOME_YOU_IGNORE:
        return { error: 'youIgnore' } as const;
      case RequestOutcome.REQUEST_OUTCOME_TOO_MANY_TODAY:
        return { error: 'tooManyToday' } as const;
      case RequestOutcome.REQUEST_OUTCOME_NEEDS_EMAIL:
        return { error: 'needsEmail' } as const;
      default:
        return { done: true };
    }
  });
  if (result.done) redirect(profileLink(toUserId));
  return result;
}

/** What is wrong with the address typed to show the person is known; none when it is theirs. */
async function emailError(
  askerId: string,
  userId: string,
  email: string,
): Promise<RequestError | undefined> {
  const said = await orNothing(() => accounts().knowsEmail({ askerId, userId, email }));
  if (said?.answer === KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_YES) return undefined;
  return said?.answer === KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_TOO_MANY
    ? 'tooManyEmails'
    : 'wrongEmail';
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
  redirect(read(form, 'back') === 'profile' ? profileLink(read(form, 'uid')) : friendsLink());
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
  redirect(
    read(form, 'back') === 'profile' ? profileLink(read(form, 'uid')) : listsLink('ignored'),
  );
}

/** "add to bookmarks", from a profile; "delete", from the lists page. */
export async function setBookmark(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const bookmarkedId = read(form, 'uid');
  const on = read(form, 'on') === 'yes';
  const answer = await orNothing(() =>
    friends().setBookmark({ userId: account.userId, bookmarkedId, on }),
  );
  if (on && answer?.set) redirect(profileLink(bookmarkedId));
  redirect(listsLink('bookmarks') + (answer?.set === false ? '&full' : ''));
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
  redirect(friendsLink({ page: Number(read(form, 'page')) || 1 }));
}

/** "add to group", for every friend whose box is checked. */
export async function addToGroup(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const [groupId, friendIds] = [read(form, 'group'), readAll(form, 'friend')];
  if (friendIds.length > 0) {
    await orNothing(() => friends().addToGroup({ ownerId: account.userId, groupId, friendIds }));
  }
  redirect(
    friendsLink({
      group: read(form, 'back') || undefined,
      page: Number(read(form, 'page')) || 1,
      added: friendIds.length > 0 ? groupId : undefined,
    }),
  );
}

export async function createGroup(
  _: FormState<GroupError>,
  form: FormData,
): Promise<FormState<GroupError>> {
  const { account } = await requirePerson();
  const request = { ownerId: account.userId, name: read(form, 'name') };
  return orInvalid(async () => {
    const { outcome } = await friends().createGroup(request);
    if (outcome?.$case === 'denial') return { error: groupError(outcome.value) };
    revalidatePath('/friends/groups');
    return { done: true };
  });
}

export async function renameGroup(
  _: FormState<GroupError>,
  form: FormData,
): Promise<FormState<GroupError>> {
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

export async function invite(
  _: FormState<'tooManyInvitations'>,
  form: FormData,
): Promise<FormState<'tooManyInvitations'>> {
  const { account } = await requirePerson();
  const request = {
    userId: account.userId,
    emails: [read(form, 'email')],
    language: await getLocale(),
    message: '',
  };
  return orInvalid(async () => {
    const { sent } = await friends().invite(request);
    return sent > 0 ? { done: true } : { error: 'tooManyInvitations' };
  });
}

export type InviteFormState = {
  /** Addresses that are not complete: nothing goes until they are right. */
  wrong?: string[];
  error?: 'tooManyAtOnce' | 'tooManyToday' | 'invalid';
  sent?: number;
  /** How many did not go, because the invitations of the day ran out. */
  left?: number;
  /** What was typed, while there is something to correct. */
  emails?: string;
  message?: string;
};

const address = z.email().max(MAX_EMAIL_LENGTH);

/** Many addresses at once, apart by commas, spaces or lines, as the Help of 2008 says. */
export async function inviteMany(_: InviteFormState, form: FormData): Promise<InviteFormState> {
  const { account } = await requirePerson();
  const typed = { emails: read(form, 'emails'), message: read(form, 'message') };
  const emails = [
    ...new Set(
      typed.emails
        .toLowerCase()
        .split(/[\s,;]+/)
        .filter(Boolean),
    ),
  ];
  const wrong = emails.filter((email) => !address.safeParse(email).success);
  if (wrong.length > 0) return { ...typed, wrong: wrong.slice(0, 5) };
  if (emails.length > INVITATIONS_PER_DAY) return { ...typed, error: 'tooManyAtOnce' };
  const request = {
    userId: account.userId,
    emails,
    language: await getLocale(),
    message: typed.message,
  };
  const answer = await orNothing(() => friends().invite(request));
  if (!answer) return { ...typed, error: 'invalid' };
  if (answer.sent === 0) return { ...typed, error: 'tooManyToday' };
  return { sent: answer.sent, left: emails.length - answer.sent };
}

function groupError(denial: GroupDenial): GroupError | 'invalid' {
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
function orInvalid<Problem extends string>(
  send: () => Promise<FormState<Problem>>,
): Promise<FormState<Problem>> {
  return unlessInvalid(send(), { error: 'invalid' as const });
}

/** For links and buttons with nothing typed: a forged one changes nothing, and says nothing. */
function orNothing<Result>(send: () => Promise<Result>): Promise<Result | undefined> {
  return unlessInvalid(send(), undefined);
}
