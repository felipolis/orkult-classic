import { StarterGroup } from '@orkult/contracts/friends';
import type { FieldName, Tab } from '@orkult/contracts/profile-fields';
import { Audience, Gender, type General, Relationship } from '@orkult/contracts/profiles';

/** Every sample person signs in with it. Only for the local machine. */
export const PASSWORD = 'orkult-sample';

/** Everyone the command creates. Fictional people; the photos were made for Orkult. */
export type SamplePerson = {
  key: string;
  email: string;
  language: 'pt-BR' | 'en';
  general: General;
  /** In photos/; Felix and Lu have none, to show the grey silhouette. */
  photo?: string;
};

type Details = [
  key: string,
  firstName: string,
  lastName: string,
  gender: Gender,
  relationship: Relationship,
  birth: `${number}-${number}-${number}`,
  city: string,
  state: string,
  country: string,
  language: SamplePerson['language'],
  photo: string | undefined,
];

const F = Gender.GENDER_FEMALE;
const M = Gender.GENDER_MALE;
const R = Relationship;

const details: Details[] = [
  [
    'alice',
    'Alice',
    'Morgan',
    F,
    R.RELATIONSHIP_SINGLE,
    '1986-02-18',
    'São Paulo',
    'SP',
    'BR',
    'pt-BR',
    '01.jpg',
  ],
  [
    'ben',
    'Ben',
    'Carter',
    M,
    R.RELATIONSHIP_COMMITTED,
    '1984-07-03',
    'Rio de Janeiro',
    'RJ',
    'BR',
    'pt-BR',
    '02.jpg',
  ],
  [
    'chloe',
    'Chloe',
    'Bennett',
    F,
    R.RELATIONSHIP_SINGLE,
    '1989-11-25',
    'Belo Horizonte',
    'MG',
    'BR',
    'pt-BR',
    '03.jpg',
  ],
  [
    'daniel',
    'Daniel',
    'Hayes',
    M,
    R.RELATIONSHIP_MARRIED,
    '1981-04-09',
    'Porto Alegre',
    'RS',
    'BR',
    'pt-BR',
    '04.jpg',
  ],
  [
    'emma',
    'Emma',
    'Collins',
    F,
    R.RELATIONSHIP_OPEN_RELATIONSHIP,
    '1987-09-14',
    'London',
    '',
    'GB',
    'en',
    '05.jpg',
  ],
  [
    'felix',
    'Felix',
    'Turner',
    M,
    R.RELATIONSHIP_NO_ANSWER,
    '1983-12-01',
    'Boston',
    'MA',
    'US',
    'en',
    undefined,
  ],
  [
    'grace',
    'Grace',
    'Mitchell',
    F,
    R.RELATIONSHIP_COMMITTED,
    '1985-06-22',
    'Salvador',
    'BA',
    'BR',
    'pt-BR',
    '07.jpg',
  ],
  [
    'henry',
    'Henry',
    'Brooks',
    M,
    R.RELATIONSHIP_SINGLE,
    '1988-01-30',
    'Curitiba',
    'PR',
    'BR',
    'pt-BR',
    '08.jpg',
  ],
  [
    'isla',
    'Isla',
    'Parker',
    F,
    R.RELATIONSHIP_SINGLE,
    '1990-03-12',
    'Recife',
    'PE',
    'BR',
    'pt-BR',
    '09.jpg',
  ],
  [
    'jack',
    'Jack',
    'Sullivan',
    M,
    R.RELATIONSHIP_MARRIED,
    '1963-08-05',
    'Florianópolis',
    'SC',
    'BR',
    'pt-BR',
    '10.jpg',
  ],
  [
    'lily',
    'Lily',
    'Foster',
    F,
    R.RELATIONSHIP_SINGLE,
    '1986-10-19',
    'Toronto',
    'ON',
    'CA',
    'en',
    '11.jpg',
  ],
  [
    'noah',
    'Noah',
    'Reed',
    M,
    R.RELATIONSHIP_SINGLE,
    '1989-05-27',
    'Manaus',
    'AM',
    'BR',
    'pt-BR',
    '12.jpg',
  ],
  // Of the staff of Orkult, who answers the reports: no friends, no photo.
  [
    'lu',
    'Lu',
    'Bishop',
    F,
    R.RELATIONSHIP_NO_ANSWER,
    '1985-08-09',
    'São Paulo',
    'SP',
    'BR',
    'pt-BR',
    undefined,
  ],
];

/** Made one of the staff, as only a command can. */
export const STAFF = 'lu';

export const people: SamplePerson[] = details.map(
  ([
    key,
    firstName,
    lastName,
    gender,
    relationship,
    birth,
    city,
    state,
    country,
    language,
    photo,
  ]) => {
    const [year, month, day] = birth.split('-').map(Number) as [number, number, number];
    return {
      key,
      email: `${key}@example.com`,
      language,
      photo,
      general: {
        firstName,
        lastName,
        gender,
        relationship,
        relationshipAudience: Audience.AUDIENCE_EVERYONE,
        birthDay: day,
        birthMonth: month,
        birthdayAudience: Audience.AUDIENCE_FRIENDS,
        birthYear: year,
        birthYearAudience: Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
        city,
        state,
        country,
        placeAudience: Audience.AUDIENCE_EVERYONE,
      },
    };
  },
);

/** Who is friends with whom: the first asks, the second says yes. */
export const friendships: [string, string][] = [
  ['alice', 'ben'],
  ['alice', 'chloe'],
  ['alice', 'daniel'],
  ['alice', 'emma'],
  ['alice', 'felix'],
  ['alice', 'grace'],
  ['alice', 'henry'],
  ['alice', 'isla'],
  ['alice', 'jack'],
  ['ben', 'chloe'],
  ['ben', 'daniel'],
  ['ben', 'noah'],
  ['chloe', 'isla'],
  ['emma', 'lily'],
  ['grace', 'henry'],
  ['jack', 'daniel'],
];

/** Requests left waiting, so the home page shows them. */
export const pendingRequests: { from: string; to: string; message: string }[] = [
  { from: 'lily', to: 'alice', message: 'Hi Alice! We met at Emma’s birthday party in London.' },
  { from: 'noah', to: 'chloe', message: 'Oi Chloe, sou amigo do Ben da faculdade :)' },
];

/** Friends put in the groups every account starts with. */
export const groups: { owner: string; friend: string; starter: StarterGroup }[] = [
  { owner: 'alice', friend: 'ben', starter: StarterGroup.STARTER_GROUP_BEST_FRIENDS },
  { owner: 'alice', friend: 'grace', starter: StarterGroup.STARTER_GROUP_BEST_FRIENDS },
  { owner: 'alice', friend: 'chloe', starter: StarterGroup.STARTER_GROUP_SCHOOL },
  { owner: 'alice', friend: 'daniel', starter: StarterGroup.STARTER_GROUP_WORK },
  { owner: 'alice', friend: 'jack', starter: StarterGroup.STARTER_GROUP_FAMILY },
];

/**
 * Scraps, oldest first. An answer names the scrap it answers, which must be on the page of whoever
 * answers; it goes to the page of that scrap's author. Alice gets more than ten, to show the pages.
 */
export const scraps: { key: string; from: string; to: string; text: string; answers?: string }[] = [
  {
    key: 'b1',
    from: 'ben',
    to: 'alice',
    text: 'Alice!! Did you see the photos from Saturday? [:D]',
  },
  { key: 'a1', from: 'alice', to: 'ben', text: 'Not yet, send them to me! [;)]', answers: 'b1' },
  { key: 'b2', from: 'ben', to: 'alice', text: 'Sending tonight, promise [8)]', answers: 'a1' },
  {
    key: 'c1',
    from: 'chloe',
    to: 'alice',
    text: '[pink]Happy birthday, Alice![/pink] [:)] Have a [b]wonderful[/b] day!',
  },
  { key: 'd1', from: 'daniel', to: 'alice', text: 'Meeting moved to 3pm tomorrow, ok?' },
  {
    key: 'e1',
    from: 'emma',
    to: 'alice',
    text: 'Miss you already [:(]\nCome back to London soon!',
  },
  { key: 'f1', from: 'felix', to: 'alice', text: '[blue]Bom dia[/blue] from Lisbon [:P]' },
  { key: 'g1', from: 'grace', to: 'alice', text: 'Is the book club still on Thursday? [:o]' },
  { key: 'h1', from: 'henry', to: 'alice', text: '[i]Who ate the last cookie?[/i] [:x]' },
  { key: 'i1', from: 'isla', to: 'alice', text: 'Look at this <b>song</b>, you will love it [/)]' },
  { key: 'j1', from: 'jack', to: 'alice', text: 'Mom says dinner is at 7 on Sunday.' },
  {
    key: 'c2',
    from: 'chloe',
    to: 'alice',
    text: '[u]Reminder:[/u] bring the [green]camera[/green]!',
  },
  { key: 'g2', from: 'grace', to: 'alice', text: 'Thanks for the cake recipe [:D]' },
  { key: 'b3', from: 'ben', to: 'alice', text: 'Photos are up! [orange]Finally[/orange] [:)]' },
  { key: 'l1', from: 'lily', to: 'chloe', text: 'Hi Chloe, nice to meet you [:)]' },
  { key: 'n1', from: 'noah', to: 'ben', text: 'E aí Ben, tudo certo pro jogo de sábado?' },
];

/** Between friends; the accepted ones show on the owner's profile, the others wait for an answer. */
export const testimonials: { from: string; to: string; text: string; accepted: boolean }[] = [
  {
    from: 'ben',
    to: 'alice',
    text: 'A [b]Alice[/b] é aquela amiga que aparece com bolo no seu aniversário e ainda lembra o nome do seu cachorro. Te adoro! [:)]',
    accepted: true,
  },
  {
    from: 'chloe',
    to: 'alice',
    text: 'Companheira de trilha, de show e de [i]todas[/i] as conversas até as 3 da manhã. [pink]Amiga pra vida toda![/pink]',
    accepted: true,
  },
  {
    from: 'grace',
    to: 'alice',
    text: 'Alice, você ainda me deve aquele café! Mas é a pessoa mais gentil que eu conheço [:D]',
    accepted: false,
  },
  {
    from: 'noah',
    to: 'ben',
    text: 'O Ben é o melhor goleiro do time de sábado. E o pior pra chegar no horário [;)]',
    accepted: true,
  },
];

/** The line under the name; formatting codes as people typed them. */
export const statuses: { key: string; text: string }[] = [
  { key: 'alice', text: '[b]Weekend[/b] at the beach [:D]' },
  { key: 'ben', text: 'Studying for finals... [:(]' },
  { key: 'chloe', text: '[pink]New haircut![/pink]' },
];

/**
 * The five tabs of "editar perfil", as option ids and text. A key left out keeps its default,
 * friends; the phone Alice shows to everyone and the one only she sees test the keys.
 */
export const profileTabs: {
  key: string;
  tab: Tab;
  fields: Partial<Record<FieldName, string[]>>;
  keys?: Record<string, Audience>;
}[] = [
  {
    key: 'alice',
    tab: 'general',
    fields: {
      languages: ['pt-BR', 'en-US'],
      hereFor: ['friends', 'dating'],
      datingWith: ['men-and-women'],
      aboutMe: ['Photographer on weekends.\nBeach, strong coffee and long walks.'],
    },
  },
  {
    key: 'alice',
    tab: 'social',
    fields: {
      children: ['no'],
      humor: ['friendly', 'clever'],
      hometown: ['Campinas'],
      music: ['MPB, indie rock\nThe Beatles'],
      books: ['One Hundred Years of Solitude'],
    },
  },
  {
    key: 'alice',
    tab: 'contact',
    fields: { homePhone: ['(11) 3456-7890'], mobilePhone: ['(11) 98765-4321'] },
    keys: { homePhone: Audience.AUDIENCE_EVERYONE, mobilePhone: Audience.AUDIENCE_ONLY_ME },
  },
  {
    key: 'alice',
    tab: 'professional',
    fields: {
      education: ['bachelor'],
      college: ['University of São Paulo'],
      major: ['Design'],
      occupation: ['Graphic designer'],
      industry: ['arts'],
    },
  },
  {
    key: 'alice',
    tab: 'personal',
    fields: { headline: ['Always with a camera'], eyes: ['brown'], height: ['168'] },
  },
  {
    key: 'ben',
    tab: 'general',
    fields: { languages: ['en-US', 'es'], hereFor: ['friends', 'activity-partners'] },
  },
  {
    key: 'ben',
    tab: 'social',
    fields: { sports: ['Football on Sundays'], smoking: ['no'], hometown: ['Curitiba'] },
  },
];

/**
 * Private lists; only of someone who filled in the personal tab, here Alice. None is mutual, so
 * running the tool sends no e-mail.
 */
export const crushLists: { owner: string; person: string; list: 'crushes' | 'hot' }[] = [
  { owner: 'ben', person: 'alice', list: 'crushes' },
  { owner: 'grace', person: 'alice', list: 'hot' },
];

/** Who is a fan of whom; only between friends. */
export const fans: { fan: string; idol: string }[] = [
  { fan: 'ben', idol: 'alice' },
  { fan: 'chloe', idol: 'alice' },
  { fan: 'grace', idol: 'alice' },
  { fan: 'alice', idol: 'ben' },
];

/** Karma, 0 to 3 in each category. Alice has enough raters to show it; Ben does not yet. */
export const ratings: {
  rater: string;
  rated: string;
  trusty: number;
  cool: number;
  sexy: number;
}[] = [
  { rater: 'ben', rated: 'alice', trusty: 3, cool: 3, sexy: 2 },
  { rater: 'chloe', rated: 'alice', trusty: 3, cool: 2, sexy: 1 },
  { rater: 'daniel', rated: 'alice', trusty: 2, cool: 3, sexy: 1 },
  { rater: 'emma', rated: 'alice', trusty: 3, cool: 2, sexy: 0 },
  { rater: 'alice', rated: 'ben', trusty: 3, cool: 2, sexy: 1 },
];

/** Feeds on profiles, served by this tool from this computer while it runs (feeds.ts). */
export const sampleFeeds: {
  owner: string;
  path: string;
  title: string;
  site: string;
  items: { title: string; date: string }[];
}[] = [
  {
    owner: 'alice',
    path: '/alice/photo-walks.xml',
    title: "Alice's photo walks",
    site: 'https://alice-photos.example.com/',
    items: [
      { title: 'Ipanema at sunrise', date: '2008-12-14T07:10:00Z' },
      { title: 'Trying the new 50mm lens', date: '2008-12-06T15:30:00Z' },
      { title: 'Rainy afternoon in Santa Teresa', date: '2008-11-22T17:45:00Z' },
    ],
  },
  {
    owner: 'alice',
    path: '/alice/coffee.xml',
    title: 'Coffee notes',
    site: 'https://coffee-notes.example.com/',
    items: [
      { title: 'A small café near the beach', date: '2008-12-10T10:00:00Z' },
      { title: 'French press or espresso?', date: '2008-11-30T09:20:00Z' },
    ],
  },
  {
    owner: 'ben',
    path: '/ben/saturday-league.xml',
    title: 'Saturday league results',
    site: 'https://saturday-league.example.com/',
    items: [
      { title: 'Round 12: a draw in the rain', date: '2008-12-13T19:00:00Z' },
      { title: 'Round 11: three goals in the second half', date: '2008-12-06T19:00:00Z' },
    ],
  },
];
