// Fills Orkult with people around one of them, Nina, to see every page with much to show: hundreds
// of friends, fans, scraps, testimonials, members, posts, votes, photos, comments and guests. All
// through the calls the site makes. The people of "pnpm sample-people" are left as they are.
// Running it again makes only the parts that are not there yet; one begun counts as made.
//   pnpm sample-crowd [people]      (300 when left out; with pnpm dev running)
import { randomUUID } from 'node:crypto';
import {
  Access,
  ContentPrivacy,
  JoinOutcome,
  SectionMode,
  VoteOutcome,
} from '@orkult/contracts/communities';
import { MAX_INVITED_AT_ONCE } from '@orkult/contracts/event-rules';
import { GuestAnswer, Privacy } from '@orkult/contracts/events';
import { AlbumAudience } from '@orkult/contracts/media';
import { Folder } from '@orkult/contracts/messages';
import { Audience, Gender, type General, Relationship } from '@orkult/contracts/profiles';
import { accountOf, befriend, profileOf } from './accounts.ts';
import { upload } from './media.ts';
import { PASSWORD } from './people.ts';
import {
  closeAll,
  communities,
  events,
  friends,
  media,
  messages,
  profiles,
  scraps,
  testimonials,
} from './services.ts';

const NINA = 'nina@example.com';
/** Calls going at the same time. */
const TOGETHER = 12;
/** Each person's friends besides Nina: whoever comes right after them. */
const NEIGHBORS = 8;
/** Requests to Nina left waiting. */
const WAITING = 40;
const TESTIMONIALS = 100;
const TOPICS = 45;
const SMALL_COMMUNITIES = 60;
const PHOTOS = 46;
const PHOTO_COMMENTS = 100;
const MESSAGES = 90;

const WOMEN = [
  'Amy',
  'Bella',
  'Clara',
  'Diana',
  'Elena',
  'Fiona',
  'Gemma',
  'Hannah',
  'Ivy',
  'Julia',
];
const MEN = ['Adam', 'Bruno', 'Caleb', 'David', 'Ethan', 'Frank', 'George', 'Hugo', 'Ian', 'Jonas'];
const LAST_NAMES = [
  ...['Adams', 'Baker', 'Clark', 'Dawson', 'Ellis', 'Foster', 'Gibson', 'Harper'],
  ...['Irwin', 'Jensen', 'Keller', 'Lawson', 'Mercer', 'Norris', 'Osborne', 'Palmer'],
];
const PLACES = [
  ['São Paulo', 'SP', 'BR'],
  ['Rio de Janeiro', 'RJ', 'BR'],
  ['Salvador', 'BA', 'BR'],
  ['Porto Alegre', 'RS', 'BR'],
  ['Lisbon', '', 'PT'],
  ['Mumbai', '', 'IN'],
] as const;
const WOMENS_FACES = ['01', '03', '05', '07', '09', '11'];
const MENS_FACES = ['02', '04', '08', '10', '12'];
const PICTURES = [
  ...['beach-sunset.jpg', 'beach-coconuts.jpg', 'beach-umbrellas.jpg', 'birthday-cake.jpg'],
  ...['football-pitch.jpg', 'football-boots.jpg', 'sailing-harbor.jpg', 'sailing-deck.jpg'],
];
const LINES = [
  'Hey Nina! [:)] How was the weekend?',
  'Long time no see! Coffee on Friday?',
  '[b]Great[/b] party yesterday [:D]',
  'Did you hear the new album? [8)]',
  'Só passando pra deixar um oi [;)]',
  'Saudades! Vamos marcar alguma coisa.\nPode ser no sábado?',
];

const size = Number(process.argv[2] ?? 300);
if (!Number.isInteger(size) || size <= WAITING) {
  throw new Error(`Say how many people, more than ${WAITING}: pnpm sample-crowd 300`);
}

const nina = await personOf(
  NINA,
  'pt-BR',
  generalOf('Nina', 'Walker', Gender.GENDER_FEMALE, 0),
  '01.jpg',
  0,
);
const crowd = await inParallel(
  Array.from({ length: size }, (_, index) => index + 1),
  (n) => {
    const woman = n % 2 === 0;
    return personOf(
      `crowd-${n}@example.com`,
      n % 3 === 0 ? 'en' : 'pt-BR',
      generalOf(
        pick(woman ? WOMEN : MEN, Math.floor(n / 2)),
        pick(LAST_NAMES, Math.floor(n / 7) + n),
        woman ? Gender.GENDER_FEMALE : Gender.GENDER_MALE,
        n,
      ),
      // The faces repeat, and every other person keeps the grey silhouette.
      n % 4 < 2
        ? `${pick(woman ? WOMENS_FACES : MENS_FACES, Math.floor(n / 4) + Math.floor(n / 20))}.jpg`
        : undefined,
      n,
    );
  },
);
say(`${size} people`);

const friendsOfNina = crowd.slice(WAITING);
await inParallel(friendsOfNina, (person) => befriend(person, nina));
for (let gap = 1; gap <= NEIGHBORS; gap++) {
  await inParallel(crowd.slice(gap), (person, index) => befriend(crowd[index] ?? '', person));
}
say('friendships');

await fillProfile();
say('profile');
const { communities: joined } = await communities.listCommunitiesOf({ userId: nina, page: 1 });
if (joined.length === 0) await fillCommunities();
say('communities');
const { albums } = await media.listAlbums({ ownerId: nina, viewerId: nina });
if (albums.length === 0) await fillAlbum();
say('photos');
await fillEvent();
say('event');
const { messages: inbox } = await messages.listMessages({
  ownerId: nina,
  folder: Folder.FOLDER_INBOX,
  pageSize: 1,
  page: { $case: 'newest', value: true },
});
if (inbox.length === 0) await fillInbox();
if ((await scraps.countScraps({ ownerId: nina, viewerId: nina })).total === 0) await fillScraps();
say('messages and scraps');
closeAll();
console.log(`Ready. Sign in as ${NINA}, with the password "${PASSWORD}".`);

/** Requests waiting, fans, karma, visits, statuses and testimonials: made again, they stay as they are. */
async function fillProfile(): Promise<void> {
  await inParallel(crowd.slice(0, WAITING), async (fromUserId) => {
    await friends.requestFriendship({
      fromUserId,
      toUserId: nina,
      message: 'Lembra de mim?',
      knowsEmail: false,
    });
  });
  await inParallel(friendsOfNina, async (person, n) => {
    await profiles.setFan({ fanId: person, idolId: nina, fan: true });
    await profiles.rate({ raterId: person, ratedId: nina, trusty: 3, cool: n % 4, sexy: n % 3 });
    await profiles.recordVisit({ ownerId: nina, visitorId: person });
    await profiles.setStatus({ userId: person, text: pick(LINES, n) });
  });
  await inParallel(friendsOfNina.slice(0, TESTIMONIALS), async (authorId, n) => {
    const { written } = await testimonials.listWritten({ authorId, page: 1 });
    if (written.some(({ ownerId }) => ownerId === nina)) return;
    const { outcome } = await testimonials.writeTestimonial({
      authorId,
      ownerId: nina,
      text: `A Nina é [b]demais[/b]! Depoimento número ${n + 1} [:)]`,
    });
    if (outcome?.$case !== 'written') throw new Error('A testimonial was refused');
    if (n % 5 === 0) return;
    const testimonialId = outcome.value.id;
    await testimonials.answerTestimonial({ ownerId: nina, testimonialId, accept: true });
  });
}

async function fillInbox(): Promise<void> {
  await inParallel(friendsOfNina.slice(0, MESSAGES), async (senderId, n) => {
    const { outcome } = await messages.sendMessage({
      senderId,
      sendKey: randomUUID(),
      to: { $case: 'personId', value: nina },
      subject: `Mensagem ${n + 1}`,
      body: pick(LINES, n),
    });
    if (outcome?.$case !== 'sent') throw new Error('A message was refused');
  });
}

async function fillScraps(): Promise<void> {
  await inParallel(friendsOfNina, async (authorId, n) => {
    const { outcome } = await scraps.sendScrap({
      authorId,
      ownerId: nina,
      text: pick(LINES, n),
      sendKey: randomUUID(),
    });
    if (outcome?.$case !== 'scrap') throw new Error('A scrap was refused');
  });
}

/** One community with everybody, a long topic and a poll they all voted in; and many small ones. */
async function fillCommunities(): Promise<void> {
  const big = await communityOf(nina, 'Everybody Here');
  await inParallel(crowd, (person) => join(person, big));
  const long = await topicOf(big, nina, 'Say hello! (a long one)');
  await inParallel(crowd, async (authorId, n) => {
    const { outcome } = await communities.reply({
      topicId: long,
      authorId,
      body: pick(LINES, n),
      anonymous: false,
    });
    if (outcome?.$case !== 'posted') throw new Error('A post was refused');
  });
  await inParallel(crowd.slice(0, TOPICS), (person, n) => topicOf(big, person, `Topic ${n + 1}`));
  const poll = await communities.createPoll({
    communityId: big,
    authorId: nina,
    question: 'Qual o melhor dia da semana?',
    description: '',
    options: ['sexta', 'sábado', 'domingo'].map((text) => ({ text, image: Buffer.alloc(0) })),
    multiple: false,
    openToAll: false,
  });
  if (poll.outcome?.$case !== 'created') throw new Error('The poll was refused');
  const pollId = poll.outcome.value.id;
  await inParallel(crowd, async (voterId, n) => {
    const { outcome } = await communities.vote({
      pollId,
      voterId,
      options: [n % 3],
      visible: n % 2 === 0,
    });
    if (outcome !== VoteOutcome.VOTE_OUTCOME_COUNTED) throw new Error('A vote was refused');
  });
  await inParallel(crowd.slice(0, SMALL_COMMUNITIES), async (owner, n) => {
    await join(nina, await communityOf(owner, `Small Club ${n + 1}`));
  });
}

/** An album of several pages, and a photo everybody comments. */
async function fillAlbum(): Promise<void> {
  const { outcome } = await media.createAlbum({
    ownerId: nina,
    draft: {
      title: 'The whole year',
      description: '',
      audience: AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
      chosenIds: [],
      chosenGroupIds: [],
    },
  });
  if (outcome?.$case !== 'created') throw new Error('The album was refused');
  const into = { $case: 'albumId', value: outcome.value.id } as const;
  const photos = await inParallel(Array.from({ length: PHOTOS }), (_, n) =>
    upload(nina, into, pick(PICTURES, n)),
  );
  const [photoId] = photos as [string];
  await inParallel(friendsOfNina.slice(0, PHOTO_COMMENTS), async (authorId, n) => {
    const comment = await media.commentPhoto({ authorId, photoId, text: pick(LINES, n) });
    if (comment.outcome?.$case !== 'written') throw new Error('A comment was refused');
  });
}

/** An open event with all the friends: some invited, the others joining by themselves. */
async function fillEvent(): Promise<void> {
  const invited = friendsOfNina.slice(0, MAX_INVITED_AT_ONCE);
  const eventId = await eventWith(invited);
  const { GUEST_ANSWER_YES: YES, GUEST_ANSWER_MAYBE: MAYBE, GUEST_ANSWER_NO: NO } = GuestAnswer;
  // One in five of those invited has not answered.
  await inParallel(invited, async (userId, n) => {
    if (n % 5 === 0) return;
    const answer = pick([YES, YES, MAYBE, NO], n);
    const { answered } = await events.answer({ userId, eventId, answer });
    if (!answered) throw new Error('An answer to the event was refused');
  });
  // Whoever is going already is not taken again.
  await inParallel(friendsOfNina.slice(invited.length), (userId) =>
    events.join({ userId, eventId }),
  );
}

/** Nina's event of the next days, made when there is none. */
async function eventWith(guestIds: string[]): Promise<string> {
  const title = 'New year at the park';
  const [from = '', date = ''] = [0, 6].map((days) =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10),
  );
  const { events: ofWeek } = await events.listWeek({ viewerId: nina, personId: nina, from });
  const there = ofWeek.find((event) => event.title === title);
  if (there) return there.id;
  const { outcome } = await events.createEvent({
    ownerId: nina,
    draft: {
      title,
      privacy: Privacy.PRIVACY_OPEN,
      date,
      time: '16:00',
      timeZone: 'America/Sao_Paulo',
      address: '',
      details: 'Everybody is welcome [:D]',
    },
    guestIds,
  });
  if (outcome?.$case !== 'eventId') throw new Error('The event was refused');
  return outcome.value;
}

async function communityOf(ownerId: string, name: string): Promise<string> {
  const { SECTION_MODE_SHOWN: SHOWN } = SectionMode;
  const { outcome } = await communities.createCommunity({
    ownerId,
    draft: {
      name,
      description: `${name}: for whoever wants to come in.`,
      category: 'other',
      language: 'pt-BR',
      country: 'BR',
      access: Access.ACCESS_OPEN,
      emailDomain: '',
      content: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
      sections: { forum: SHOWN, polls: SHOWN, events: SHOWN },
      news: false,
      newsKeywords: '',
      membersMessage: false,
      anonymousPosts: true,
      htmlFormatting: false,
    },
  });
  if (outcome?.$case !== 'created') throw new Error(`${name} was refused`);
  return outcome.value.id;
}

async function topicOf(communityId: string, authorId: string, title: string): Promise<string> {
  const { outcome } = await communities.createTopic({
    communityId,
    authorId,
    title,
    body: title,
    anonymous: false,
  });
  if (outcome?.$case !== 'created') throw new Error(`The topic "${title}" was refused`);
  return outcome.value.id;
}

async function join(userId: string, communityId: string): Promise<void> {
  const { outcome } = await communities.join({ userId, communityId });
  if (outcome !== JoinOutcome.JOIN_OUTCOME_JOINED) throw new Error('Someone could not join');
}

/** The account and the profile; each person comes from an address of their own, as in life. */
async function personOf(
  email: string,
  language: 'pt-BR' | 'en',
  general: General,
  photo: string | undefined,
  n: number,
): Promise<string> {
  const clientAddress = `10.0.${Math.floor(n / 250)}.${(n % 250) + 1}`;
  const userId = await accountOf({ email, language, clientAddress });
  await profileOf({ general, photo }, userId);
  return userId;
}

/** Different birthdays, a few each day, so there is always one coming. */
function generalOf(firstName: string, lastName: string, gender: Gender, n: number): General {
  const [city, state, country] = pick(PLACES, n);
  return {
    firstName,
    lastName,
    gender,
    relationship: Relationship.RELATIONSHIP_SINGLE,
    relationshipAudience: Audience.AUDIENCE_EVERYONE,
    birthDay: (n % 28) + 1,
    birthMonth: (n % 12) + 1,
    birthdayAudience: Audience.AUDIENCE_FRIENDS,
    birthYear: 1970 + (n % 20),
    birthYearAudience: Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
    city,
    state,
    country,
    placeAudience: Audience.AUDIENCE_EVERYONE,
  };
}

function pick<Item>(from: readonly Item[], n: number): Item {
  return from[n % from.length] as Item;
}

/** Does it for each, a few at a time, and gives the answers back in order. */
async function inParallel<Item, Answer>(
  items: Item[],
  make: (item: Item, index: number) => Promise<Answer>,
): Promise<Answer[]> {
  const answers: Answer[] = [];
  const queue = items.entries();
  const next = async () => {
    for (const [index, item] of queue) answers[index] = await make(item, index);
  };
  await Promise.all(Array.from({ length: TOGETHER }, next));
  return answers;
}

function say(done: string): void {
  console.log(`${done}: done`);
}
