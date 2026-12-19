// Creates the fictional people of Orkult through the same calls the site makes: sign-up with the
// e-mail link, profile, photo, friend requests, groups and scraps. Running it again changes nothing.
//   pnpm sample-people         (with pnpm dev or pnpm infra:up plus the services running)
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { AnswerOutcome, RequestOutcome } from '@orkult/contracts/friends';
import { signUpLinkFor } from './mailbox.ts';
import {
  friendships,
  groups,
  PASSWORD,
  pendingRequests,
  people,
  type SamplePerson,
  scraps as sampleScraps,
} from './people.ts';
import { accounts, closeAll, friends, profiles, scraps } from './services.ts';

const HERE = '127.0.0.1';

const ids = new Map<string, string>();
for (const person of people) {
  const userId = await accountOf(person);
  ids.set(person.key, userId);
  await profileOf(person, userId);
}
const id = (key: string) => ids.get(key) ?? '';

for (const [asking, answering] of friendships) {
  const { outcome } = await friends.requestFriendship({
    fromUserId: id(asking),
    toUserId: id(answering),
    message: '',
  });
  if (outcome === RequestOutcome.REQUEST_OUTCOME_SENT) {
    const answer = await friends.answerRequest({
      userId: id(answering),
      fromUserId: id(asking),
      accept: true,
      groupIds: [],
    });
    if (answer.outcome !== AnswerOutcome.ANSWER_OUTCOME_FRIENDS)
      throw new Error(`${answering} could not accept ${asking}`);
  }
}

for (const { owner, friend, starter } of groups) {
  const { groups: owned } = await friends.listGroups({
    ownerId: id(owner),
    friendId: id(friend),
  });
  const inGroups = owned.filter((group) => group.hasFriend || group.starter === starter);
  await friends.setFriendGroups({
    ownerId: id(owner),
    friendId: id(friend),
    groupIds: inGroups.map((group) => group.groupId),
  });
}

for (const { from, to, message } of pendingRequests) {
  await friends.requestFriendship({ fromUserId: id(from), toUserId: id(to), message });
}

// Scraps have no key that lasts: once Alice has any, they were all left before.
if ((await scraps.countScraps({ ownerId: id('alice'), viewerId: id('alice') })).total === 0) {
  const sent = new Map<string, string>();
  for (const { key, from, to, text, answers } of sampleScraps) {
    const { outcome } = await scraps.sendScrap({
      authorId: id(from),
      ownerId: id(to),
      text,
      sendKey: randomUUID(),
      replyTo: answers && sent.get(answers),
    });
    if (outcome?.$case !== 'scrap') throw new Error(`${from} could not leave a scrap to ${to}`);
    sent.set(key, outcome.value.id);
  }
}

closeAll();
console.log(
  `${people.length} people ready. Sign in as any of them, such as alice@example.com, with the password "${PASSWORD}".`,
);

/** Signs in, or signs up with the link of the e-mail when there is no account yet. */
async function accountOf({ email, language }: SamplePerson): Promise<string> {
  const login = await accounts.logIn({
    email,
    password: PASSWORD,
    remember: false,
    clientAddress: HERE,
  });
  if (login.outcome?.$case === 'session') return userIdOf(login.outcome.value.token);

  const asked = new Date();
  await accounts.signUp({ email, password: PASSWORD, language, clientAddress: HERE });
  const token = await signUpLinkFor(email, asked);
  const confirmed = await accounts.confirmSignUp({ token, password: PASSWORD });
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

async function profileOf({ general, photo }: SamplePerson, userId: string): Promise<void> {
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
