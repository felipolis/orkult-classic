import { Access, ContentPrivacy, SectionMode } from '@orkult/contracts/communities';
import type { Category } from '@orkult/contracts/community-rules';

export type SampleCommunity = {
  owner: string;
  name: string;
  description: string;
  category: Category;
  language: string;
  country: string;
  access: Access;
  /** Only for Access.ACCESS_VALIDATED. */
  emailDomain?: string;
  content: ContentPrivacy;
  /** Left out: every section on the community's page. */
  sections?: { forum?: SectionMode; polls?: SectionMode; events?: SectionMode };
  /** What "notícias relacionadas" looks for; left out, the community has none. */
  newsKeywords?: string;
  /** Only for Access.ACCESS_MODERATED: the owner and moderators may write to every member. */
  membersMessage?: boolean;
  /** The file in communities/, made in Google Flow. */
  photo: string;
  /** Who joins, in order; in a moderated community each is accepted by the owner. */
  members: string[];
  moderators?: string[];
  /** Who asked to join and waits, so the owner's home shows the request. */
  waiting?: string[];
  /** A transfer left unanswered, so this member's home shows the yellow notice. */
  offeredTo?: string;
  topics?: {
    author: string;
    title: string;
    posts: { author: string; body: string; anonymous?: boolean }[];
  }[];
  polls?: {
    author: string;
    question: string;
    description?: string;
    options: string[];
    /** Whether each person may choose more than one answer. */
    multiple?: boolean;
    /** Days from now; left out, the poll never ends. */
    endsInDays?: number;
    votes: { voter: string; options: number[] }[];
  }[];
  /** inDays from now, negative for one that already happened, at hour o'clock. */
  events?: {
    author: string;
    title: string;
    description: string;
    place: string;
    inDays: number;
    hour: number;
  }[];
};

/** Communities in the order they are made: an owner's first is the first in their lists. */
export const communities: SampleCommunity[] = [
  {
    owner: 'ben',
    name: 'Saturday Football',
    description: 'Every Saturday at 5, rain or shine. Bring water and good will!',
    category: 'recreation_sports',
    language: 'pt-BR',
    country: 'BR',
    access: Access.ACCESS_OPEN,
    content: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    photo: 'football.jpg',
    members: ['noah', 'daniel', 'henry', 'alice', 'chloe'],
    moderators: ['noah'],
    topics: [
      {
        author: 'ben',
        title: "Who's in this Saturday?",
        posts: [
          { author: 'ben', body: 'Write your name here so we know how many teams [:)]' },
          { author: 'noah', body: 'In! [8)]' },
          { author: 'daniel', body: 'In, but I can only stay until 7.' },
          { author: 'henry', body: '[b]In[/b], and I bring the ball this time.' },
        ],
      },
      {
        author: 'noah',
        title: 'New shirts',
        posts: [
          { author: 'noah', body: 'Blue or green this year? Vote in the poll!' },
          { author: 'ben', body: 'Blue, always blue [;)]' },
        ],
      },
    ],
    polls: [
      {
        author: 'noah',
        question: 'Colour of the new shirts?',
        options: ['Blue', 'Green', 'Yellow'],
        endsInDays: 10,
        votes: [
          { voter: 'ben', options: [0] },
          { voter: 'noah', options: [1] },
          { voter: 'daniel', options: [0] },
          { voter: 'henry', options: [0] },
        ],
      },
    ],
    events: [
      {
        author: 'ben',
        title: 'Saturday match',
        description: 'Two teams of seven. Losers buy the drinks.',
        place: 'Aterro do Flamengo, field 3',
        inDays: 6,
        hour: 17,
      },
      {
        author: 'ben',
        title: 'End of year barbecue',
        description: 'At my place, bring something to grill.',
        place: 'Copacabana',
        inDays: -5,
        hour: 13,
      },
    ],
  },
  {
    owner: 'grace',
    name: 'Thursday Book Club',
    description: 'One book a month, a long talk every Thursday. Ask to join and say hi!',
    category: 'hobbies_crafts',
    language: 'pt-BR',
    country: 'BR',
    access: Access.ACCESS_MODERATED,
    content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS,
    membersMessage: true,
    photo: 'books.jpg',
    members: ['henry', 'alice', 'emma'],
    moderators: ['henry'],
    waiting: ['isla'],
    topics: [
      {
        author: 'grace',
        title: 'What do we read in January?',
        posts: [
          { author: 'grace', body: 'Ideas for next month? Something short, please [:P]' },
          { author: 'alice', body: '[i]Dom Casmurro[/i]! We never finished it.' },
          { author: 'emma', body: 'Seconded.' },
        ],
      },
    ],
    polls: [
      {
        author: 'grace',
        question: 'Which day suits you best?',
        options: ['Tuesday', 'Wednesday', 'Thursday'],
        votes: [
          { voter: 'grace', options: [2] },
          { voter: 'henry', options: [2] },
          { voter: 'alice', options: [0] },
        ],
      },
    ],
    events: [
      {
        author: 'grace',
        title: 'December meeting',
        description: 'Last meeting of the year, with cake.',
        place: 'Café Tal, Rio Vermelho',
        inDays: 4,
        hour: 19,
      },
    ],
  },
  {
    owner: 'alice',
    name: 'I Love Coffee',
    description: 'For everyone who cannot start the day without a cup.',
    category: 'food_drink_wine',
    language: 'pt-BR',
    country: 'BR',
    access: Access.ACCESS_OPEN,
    content: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    sections: { events: SectionMode.SECTION_MODE_OFF },
    newsKeywords: 'café',
    photo: 'coffee.jpg',
    members: ['ben', 'chloe', 'felix', 'grace', 'isla', 'jack', 'lily', 'emma', 'noah'],
    topics: [
      {
        author: 'alice',
        title: 'How do you take yours?',
        posts: [
          { author: 'alice', body: 'Black, no sugar [:)]' },
          { author: 'felix', body: 'A [b]bica[/b], as they say in Lisbon.' },
          { author: 'jack', body: 'With milk and two sugars. Sorry [:o]' },
          { author: 'isla', body: 'Iced, always.' },
          { author: 'noah', body: 'I only drink tea. Please do not ban me.', anonymous: true },
        ],
      },
    ],
    polls: [
      {
        author: 'alice',
        question: 'How many cups a day?',
        description: 'Count the small ones too [;)]',
        options: ['One', 'Two or three', 'I lost count'],
        votes: [
          { voter: 'alice', options: [2] },
          { voter: 'ben', options: [1] },
          { voter: 'chloe', options: [0] },
          { voter: 'felix', options: [2] },
          { voter: 'jack', options: [1] },
        ],
      },
    ],
  },
  {
    owner: 'felix',
    name: 'Lisbon Lovers',
    description: 'Trams, pastéis de nata and fado. Tips for anyone going to Lisbon.',
    category: 'travel',
    language: 'en-US',
    country: 'PT',
    access: Access.ACCESS_OPEN,
    content: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    sections: { polls: SectionMode.SECTION_MODE_LEFT_ONLY },
    newsKeywords: 'Lisboa, fado',
    photo: 'lisbon.jpg',
    members: ['emma', 'alice', 'jack'],
    offeredTo: 'emma',
    topics: [
      {
        author: 'emma',
        title: 'Three days in Lisbon: what to see?',
        posts: [
          { author: 'emma', body: 'Going in March, first time. Help!' },
          { author: 'felix', body: 'Tram 28 early in the morning, then Belém for the pastéis.' },
        ],
      },
    ],
    events: [
      {
        author: 'felix',
        title: 'Fado night',
        description: 'A small house in Alfama, dinner and fado.',
        place: 'Alfama, Lisbon',
        inDays: 20,
        hour: 21,
      },
    ],
  },
  {
    owner: 'lily',
    name: 'Riverside High - Class of 2004',
    description: 'Only for the class of 2004. Join with your school e-mail.',
    category: 'alumni_schools',
    language: 'en-US',
    country: 'CA',
    access: Access.ACCESS_VALIDATED,
    emailDomain: 'riverside.example',
    content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS,
    photo: 'school.jpg',
    members: [],
    topics: [
      {
        author: 'lily',
        title: 'Ten year reunion?',
        posts: [{ author: 'lily', body: 'It is still far away, but who would come?' }],
      },
    ],
  },
  {
    owner: 'isla',
    name: 'Cats Rule',
    description: 'Photos, stories and advice about our cats. Dogs welcome too [;)]',
    category: 'pets_animals',
    language: 'pt-BR',
    country: 'BR',
    access: Access.ACCESS_OPEN,
    content: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    photo: 'cats.jpg',
    members: ['chloe', 'alice', 'noah'],
    topics: [
      {
        author: 'isla',
        title: 'Names for my new cat',
        posts: [
          { author: 'isla', body: 'Orange, very lazy, sleeps all day. Ideas?' },
          { author: 'chloe', body: 'Garfield, obviously [:D]' },
          { author: 'noah', body: 'Pumpkin!' },
        ],
      },
    ],
  },
];
