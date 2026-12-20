import { AlbumAudience } from '@orkult/contracts/media';

/** A box on a photo, in fractions of its width and height, as the site sends it. */
export type SampleArea = { x: number; y: number; width: number; height: number };

export type SamplePhoto = {
  /** The file in albums/, made in Google Flow. */
  file: string;
  caption: string;
  tags?: { person: string; area: SampleArea }[];
  comments?: { from: string; text: string }[];
};

export type SampleAlbum = {
  owner: string;
  title: string;
  description: string;
  audience: AlbumAudience;
  chosen?: string[];
  photos: SamplePhoto[];
};

/** Albums, each with its photos in order: the first is the cover. */
export const albums: SampleAlbum[] = [
  {
    owner: 'alice',
    title: 'Weekend at the beach',
    description: 'Two days of sun, sea and coconut water.',
    audience: AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
    photos: [
      {
        file: 'beach-alice.jpg',
        caption: 'Me!',
        tags: [{ person: 'alice', area: { x: 0.43, y: 0.16, width: 0.2, height: 0.38 } }],
      },
      {
        file: 'beach-sunset.jpg',
        caption: 'Sunset on Saturday',
        comments: [{ from: 'chloe', text: 'So jealous!! [:P]' }],
      },
      { file: 'beach-coconuts.jpg', caption: 'Breakfast of champions' },
      { file: 'beach-umbrellas.jpg', caption: '' },
    ],
  },
  {
    owner: 'alice',
    title: 'My birthday',
    description: 'Thanks everybody who came!',
    audience: AlbumAudience.ALBUM_AUDIENCE_FRIENDS,
    photos: [
      { file: 'birthday-cake.jpg', caption: 'Chocolate, of course' },
      {
        file: 'birthday-ben.jpg',
        caption: 'Ben and me',
        tags: [
          { person: 'alice', area: { x: 0.29, y: 0.28, width: 0.21, height: 0.34 } },
          { person: 'ben', area: { x: 0.5, y: 0.08, width: 0.22, height: 0.38 } },
        ],
        comments: [{ from: 'ben', text: 'Best party of the year! [:D]' }],
      },
      {
        file: 'birthday-grace.jpg',
        caption: 'With Grace',
        tags: [
          { person: 'alice', area: { x: 0.26, y: 0.27, width: 0.23, height: 0.42 } },
          { person: 'grace', area: { x: 0.49, y: 0.25, width: 0.26, height: 0.44 } },
        ],
        comments: [{ from: 'grace', text: 'Love this one [:)]' }],
      },
    ],
  },
  {
    owner: 'ben',
    title: 'Saturday football',
    description: 'Every Saturday at 5, rain or shine.',
    audience: AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
    photos: [
      { file: 'football-pitch.jpg', caption: 'Our pitch' },
      {
        file: 'football-ben.jpg',
        caption: 'Man of the match [8)]',
        tags: [{ person: 'ben', area: { x: 0.41, y: 0.12, width: 0.19, height: 0.35 } }],
        comments: [{ from: 'noah', text: 'Only because I passed you the ball [;)]' }],
      },
      { file: 'football-boots.jpg', caption: 'After the rain...' },
    ],
  },
  {
    owner: 'lily',
    title: 'Graduation day',
    description: 'Four years, one diploma.',
    audience: AlbumAudience.ALBUM_AUDIENCE_CHOSEN,
    chosen: ['emma'],
    photos: [
      {
        file: 'graduation-lily.jpg',
        caption: 'I did it!',
        tags: [{ person: 'lily', area: { x: 0.4, y: 0.24, width: 0.2, height: 0.33 } }],
        comments: [{ from: 'emma', text: '[b]Congratulations![/b] So proud of you <3' }],
      },
      { file: 'graduation-caps.jpg', caption: '' },
    ],
  },
  {
    owner: 'jack',
    title: 'Sailing',
    description: 'Out on the water with the old boat.',
    audience: AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
    photos: [
      {
        file: 'sailing-harbor.jpg',
        caption: 'Ready to go',
        comments: [{ from: 'daniel', text: 'Take me next time!' }],
      },
      { file: 'sailing-deck.jpg', caption: '' },
    ],
  },
];

/** "adicionar foto" in a scrap: the photo goes to the author's album of scraps. */
export const scrapWithPhoto = {
  from: 'isla',
  to: 'chloe',
  text: 'Meet my new roommate [:)]',
  file: 'scrap-cat.jpg',
};

/** Favorite videos, all of them on YouTube before December 2008. */
export const videos: { owner: string; url: string }[] = [
  { owner: 'alice', url: 'https://www.youtube.com/watch?v=dMH0bHeiRNg' },
  { owner: 'alice', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' },
  { owner: 'ben', url: 'https://www.youtube.com/watch?v=_OBlgSz8sSM' },
  { owner: 'ben', url: 'https://www.youtube.com/watch?v=J---aiyznGQ' },
];
