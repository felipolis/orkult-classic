import { readFile } from 'node:fs/promises';
import { LogInDenial } from '@orkult/contracts/accounts';
import { AnswerOutcome, RequestOutcome } from '@orkult/contracts/friends';
import { signUpLinkFor } from './mailbox.ts';
import { PASSWORD, type SamplePerson } from './people.ts';
import { accounts, friends, profiles } from './services.ts';

/** Signs in, or signs up with the link of the e-mail when there is no account yet. */
export async function accountOf({
  email,
  language,
  clientAddress = '127.0.0.1',
}: Pick<SamplePerson, 'email' | 'language'> & { clientAddress?: string }): Promise<string> {
  const login = await accounts.logIn({
    email,
    password: PASSWORD,
    remember: false,
    clientAddress,
  });
  if (login.outcome?.$case === 'session') return userIdOf(login.outcome.value.token);
  // Signing up again would only send "already a member": the staff must lift it first.
  if (login.suspendedUntil || login.outcome?.value === LogInDenial.LOG_IN_DENIAL_REMOVED) {
    throw new Error(`${email} was suspended or removed by the staff; run this again after`);
  }

  const asked = new Date();
  await accounts.signUp({ email, password: PASSWORD, language, clientAddress });
  const token = await signUpLinkFor(email, asked);
  const confirmed = await accounts.confirmSignUp({
    token,
    password: PASSWORD,
    clientAddress,
  });
  if (confirmed.outcome?.$case !== 'session')
    throw new Error(`${email} could not confirm the sign-up`);
  return userIdOf(confirmed.outcome.value.token);
}

async function userIdOf(token: string): Promise<string> {
  const { account } = await accounts.getSession({ token });
  if (!account) throw new Error('A session just opened has no account');
  await accounts.logOut({ token });
  return account.userId;
}

/** Makes the profile, with its photo, of whoever has none yet. */
export async function profileOf(
  { general, photo }: Pick<SamplePerson, 'general' | 'photo'>,
  userId: string,
): Promise<void> {
  const { profile } = await profiles.getProfile({ ownerId: userId, viewerId: userId });
  if (profile) return;
  const { outcome } = await profiles.createProfile({ userId, general, acceptsTerms: true });
  if (outcome?.$case !== 'created')
    throw new Error(`${general.firstName} could not make a profile`);
  if (photo) {
    const image = await readFile(new URL(`../photos/${photo}`, import.meta.url));
    await profiles.setPhoto({ userId, image });
  }
}

/** The first asks and the second says yes; two already friends stay so. */
export async function befriend(askingId: string, answeringId: string): Promise<void> {
  const { outcome } = await friends.requestFriendship({
    fromUserId: askingId,
    toUserId: answeringId,
    message: '',
    knowsEmail: false,
  });
  if (outcome !== RequestOutcome.REQUEST_OUTCOME_SENT) return;
  const answer = await friends.answerRequest({
    userId: answeringId,
    fromUserId: askingId,
    accept: true,
    groupIds: [],
  });
  if (answer.outcome !== AnswerOutcome.ANSWER_OUTCOME_FRIENDS)
    throw new Error(`${answeringId} could not accept ${askingId}`);
}
