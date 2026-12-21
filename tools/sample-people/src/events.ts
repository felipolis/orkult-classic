import { keptPoint, placeKey } from '@orkult/contracts/event-places';
import { GuestAnswer, Privacy } from '@orkult/contracts/events';
import { createClient } from 'redis';
import { events } from './services.ts';

/** The Redis of pnpm dev, where Eventos keeps the points it found. */
const REDIS_URL = 'redis://127.0.0.1:4779';
const KEEP_SECONDS = 30 * 24 * 60 * 60;
const TIME_ZONE = 'America/Sao_Paulo';
const DAY_MS = 86_400_000;

type SampleEvent = {
  owner: string;
  title: string;
  privacy: Privacy;
  /** Days from today. */
  inDays: number;
  time: string;
  /** With its point, so the map shows without asking Nominatim. */
  place?: { address: string; latitude: number; longitude: number };
  details: string;
  answers: Record<string, GuestAnswer>;
};

const { GUEST_ANSWER_YES: YES, GUEST_ANSWER_MAYBE: MAYBE, GUEST_ANSWER_NO: NO } = GuestAnswer;
const NONE = GuestAnswer.GUEST_ANSWER_NONE;

/** An open picnic, a public book club with an invitation Alice has not answered, a private dinner. */
const sampleEvents: SampleEvent[] = [
  {
    owner: 'alice',
    title: 'Picnic at Ibirapuera',
    privacy: Privacy.PRIVACY_OPEN,
    inDays: 5,
    time: '14:00',
    place: { address: 'Parque Ibirapuera, São Paulo', latitude: -23.5874, longitude: -46.6576 },
    details: 'Bring [b]something to eat[/b] and a blanket [:D]',
    answers: { ben: YES, grace: MAYBE, chloe: NO, isla: NONE },
  },
  {
    owner: 'grace',
    title: 'Book club: Persuasion',
    privacy: Privacy.PRIVACY_PUBLIC,
    inDays: 2,
    time: '19:30',
    place: {
      address: 'Avenida Paulista, 1578, São Paulo',
      latitude: -23.5614,
      longitude: -46.6559,
    },
    details: 'Chapters 1 to 12. I bring the coffee [8)]',
    answers: { alice: NONE, henry: YES },
  },
  {
    owner: 'ben',
    title: 'Birthday dinner',
    privacy: Privacy.PRIVACY_PRIVATE,
    inDays: 9,
    time: '20:00',
    details: 'Only close friends this year. [i]Do not tell Chloe![/i]',
    answers: { alice: YES, daniel: MAYBE },
  },
];

/**
 * Made once: an event still to come with the same title is left as it is. Its point is put where
 * Eventos looks before asking Nominatim.
 */
export async function addEvents(id: (key: string) => string): Promise<void> {
  await keepPoints();
  for (const sample of sampleEvents) await addEvent(sample, id);
}

async function keepPoints(): Promise<void> {
  const redis = createClient({ url: REDIS_URL });
  await redis.connect();
  try {
    for (const { place } of sampleEvents) {
      if (!place) continue;
      const point = keptPoint(place.latitude, place.longitude);
      await redis.set(placeKey(place.address), point, { EX: KEEP_SECONDS });
    }
  } finally {
    redis.destroy();
  }
}

async function addEvent(sample: SampleEvent, id: (key: string) => string) {
  const ownerId = id(sample.owner);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
  const date = new Date(Date.parse(`${today}T00:00:00Z`) + sample.inDays * DAY_MS)
    .toISOString()
    .slice(0, 10);
  const { events: ofWeek } = await events.listWeek({
    viewerId: ownerId,
    personId: ownerId,
    from: date,
  });
  if (ofWeek.some(({ title }) => title === sample.title)) return;

  const guests = Object.keys(sample.answers);
  const { outcome } = await events.createEvent({
    ownerId,
    draft: {
      title: sample.title,
      privacy: sample.privacy,
      date,
      time: sample.time,
      timeZone: TIME_ZONE,
      address: sample.place?.address ?? '',
      details: sample.details,
    },
    guestIds: guests.map(id),
  });
  if (outcome?.$case !== 'eventId') {
    throw new Error(`${sample.owner} could not make "${sample.title}": ${JSON.stringify(outcome)}`);
  }
  for (const [guest, answer] of Object.entries(sample.answers)) {
    if (answer === NONE) continue;
    const { answered } = await events.answer({ userId: id(guest), eventId: outcome.value, answer });
    if (!answered) throw new Error(`${guest} could not answer "${sample.title}"`);
  }
}
