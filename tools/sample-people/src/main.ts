// Creates the fictional people of Orkult through the same calls the site makes: sign-up with the
// e-mail link, profile, the other tabs, photo, status, friend requests, groups, fans, karma, crush
// lists, scraps, testimonials, albums, favorite videos, communities, updates of friends, private
// messages, chat lines, events, the four sample apps and a few reports. One of them, Lu, is made one of the staff.
// Running it again changes nothing, but for a new status a day for some friends, so the home has
// updates.
//   pnpm sample-people         (with pnpm dev or pnpm infra:up plus the services running)
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { LogInDenial } from '@orkult/contracts/accounts';
import { AnswerOutcome, RequestOutcome } from '@orkult/contracts/friends';
import { keysOf } from '@orkult/contracts/profile-fields';
import { Audience, CrushList, FeedDenial } from '@orkult/contracts/profiles';
import { addCommunities } from './add-communities.ts';
import { addApps } from './apps.ts';
import { addChat } from './chat.ts';
import { addEvents } from './events.ts';
import { serveSampleFeeds } from './feeds.ts';
import { signUpLinkFor } from './mailbox.ts';
import { addMedia } from './media.ts';
import { addMessages } from './messages.ts';
import {
  crushLists,
  fans,
  friendships,
  groups,
  PASSWORD,
  pendingRequests,
  people,
  profileTabs,
  ratings,
  type SamplePerson,
  STAFF,
  sampleFeeds,
  scraps as sampleScraps,
  testimonials as sampleTestimonials,
  statuses,
} from './people.ts';
import { addReports } from './reports.ts';
import { accounts, closeAll, friends, profiles, scraps, testimonials } from './services.ts';
import { addFreshUpdates } from './updates.ts';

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

// A tab is written whole, so writing it again leaves it as it was.
for (const { key, tab, fields, keys } of profileTabs) {
  const { outcome } = await profiles.updateFields({
    userId: id(key),
    tab,
    fields: Object.entries(fields).map(([name, values]) => ({ name, values })),
    keys: keysOf(tab).map((name) => ({
      key: name,
      audience: keys?.[name] ?? Audience.AUDIENCE_FRIENDS,
    })),
  });
  if (outcome?.$case !== 'updated') throw new Error(`${key} could not fill the ${tab} tab`);
}

for (const { owner, person, list } of crushLists) {
  const { outcome } = await profiles.setOnList({
    ownerId: id(owner),
    personId: id(person),
    list: list === 'hot' ? CrushList.CRUSH_LIST_HOT : CrushList.CRUSH_LIST_CRUSHES,
    on: true,
  });
  if (outcome?.$case !== 'set') throw new Error(`${owner} could not add ${person} to a list`);
}

const feedSite = await serveSampleFeeds();
for (const { owner, path } of sampleFeeds) {
  const { outcome } = await profiles.addFeed({ userId: id(owner), url: feedSite.address + path });
  const added =
    outcome?.$case === 'added' || outcome?.value === FeedDenial.FEED_DENIAL_ALREADY_ADDED;
  if (!added)
    throw new Error(`${owner} could not add the feed ${path}: ${JSON.stringify(outcome)}`);
}
feedSite.close();

for (const { key, text } of statuses) {
  await profiles.setStatus({ userId: id(key), text });
}
for (const { fan, idol } of fans) {
  await profiles.setFan({ fanId: id(fan), idolId: id(idol), fan: true });
}
for (const { rater, rated, ...given } of ratings) {
  const { outcome } = await profiles.rate({ raterId: id(rater), ratedId: id(rated), ...given });
  if (outcome?.$case !== 'rated') throw new Error(`${rater} could not rate ${rated}`);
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

for (const { from, to, text, accepted } of sampleTestimonials) {
  // Written before, waiting or accepted: left as it is.
  const { written } = await testimonials.listWritten({ authorId: id(from) });
  if (written.some(({ ownerId }) => ownerId === id(to))) continue;
  const { outcome } = await testimonials.writeTestimonial({
    authorId: id(from),
    ownerId: id(to),
    text,
  });
  if (outcome?.$case !== 'written') throw new Error(`${from} could not write about ${to}`);
  if (accepted) {
    await testimonials.answerTestimonial({
      ownerId: id(to),
      testimonialId: outcome.value.id,
      accept: true,
    });
  }
}

await addMedia(id);
await addCommunities(id);
await addFreshUpdates(id);
await addMessages(id);
await addChat(id);
await addEvents(id);
await addApps(id);
await addReports(id);
grantStaff(`${STAFF}@example.com`);

closeAll();
console.log(
  `${people.length} people ready. Sign in as any of them, such as alice@example.com, with the password "${PASSWORD}".`,
);

/**
 * Only the command of Contas hands out the panel: no call of any service can. It runs through
 * the pnpm that runs this, so no shell is needed.
 */
function grantStaff(email: string): void {
  const pnpm = process.env.npm_execpath;
  if (!pnpm) throw new Error('Run this with "pnpm sample-people"');
  const args = ['--filter', '@orkult/accounts', 'grant-staff', email];
  // Installed with npm, pnpm is a script for Node; on its own, a program.
  const run = /\.[cm]?js$/.test(pnpm)
    ? spawnSync(process.execPath, [pnpm, ...args], { stdio: 'inherit' })
    : spawnSync(pnpm, args, { stdio: 'inherit' });
  if (run.status !== 0) throw new Error(`${email} could not be made one of the staff`);
}

/** Signs in, or signs up with the link of the e-mail when there is no account yet. */
async function accountOf({ email, language }: SamplePerson): Promise<string> {
  const login = await accounts.logIn({
    email,
    password: PASSWORD,
    remember: false,
    clientAddress: HERE,
  });
  if (login.outcome?.$case === 'session') return userIdOf(login.outcome.value.token);
  // Signing up again would only send "already a member": the staff must lift it first.
  if (login.suspendedUntil || login.outcome?.value === LogInDenial.LOG_IN_DENIAL_REMOVED) {
    throw new Error(`${email} was suspended or removed by the staff; run this again after`);
  }

  const asked = new Date();
  await accounts.signUp({ email, password: PASSWORD, language, clientAddress: HERE });
  const token = await signUpLinkFor(email, asked);
  const confirmed = await accounts.confirmSignUp({
    token,
    password: PASSWORD,
    clientAddress: HERE,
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
