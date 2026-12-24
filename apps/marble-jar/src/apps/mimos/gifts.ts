import type { Orkult, Person } from '@orkult/app-sdk';
import { parsed } from '../shared/app.ts';

/** The gifts there are, each a picture on this site. */
export const GIFTS = [
  { id: 'rosa', name: 'uma rosa' },
  { id: 'ursinho', name: 'um ursinho' },
  { id: 'bolo', name: 'um pedaço de bolo' },
  { id: 'cafe', name: 'um cafezinho' },
  { id: 'brigadeiros', name: 'brigadeiros' },
  { id: 'balao', name: 'um balão de coração' },
  { id: 'girassol', name: 'um girassol' },
  { id: 'estrela', name: 'uma estrela' },
] as const;

export type Gift = (typeof GIFTS)[number];

/** A gift someone sent, kept by whoever sent it. */
export type Sent = { to: string; gift: Gift['id']; note: string; at: number };

/** Each person keeps the gifts they sent; the newest are kept, so it always fits in 10 KB. */
export const SENT_KEY = 'enviados';
export const MOST_KEPT = 40;
export const MOST_NOTE = 100;

export function giftOf(id: string): Gift | undefined {
  return GIFTS.find((gift) => gift.id === id);
}

export function pictureOf(gift: Gift): string {
  return `/mimos/gifts/${gift.id}.png`;
}

function isSent(value: unknown): value is Sent {
  const sent = value as Partial<Sent> | null;
  return (
    typeof sent?.to === 'string' &&
    giftOf(String(sent.gift)) !== undefined &&
    typeof sent.note === 'string' &&
    sent.note.length <= MOST_NOTE &&
    typeof sent.at === 'number'
  );
}

function isSentList(value: unknown): value is Sent[] {
  return Array.isArray(value) && value.every(isSent);
}

/** A list of sent gifts as kept, or none when it is not one. */
export function readSent(value: string | undefined): Sent[] {
  return parsed(value, isSentList, []);
}

/** A gift and who it came from, for whoever received it. */
export type Received = Sent & { from: Person };

/** Every gift these friends sent to this person, newest first. */
export function receivedBy(
  personId: string,
  friends: Person[],
  data: Record<string, Record<string, string>>,
): Received[] {
  return friends
    .flatMap((from) =>
      readSent(data[from.userId]?.[SENT_KEY])
        .filter((sent) => sent.to === personId)
        .map((sent) => ({ ...sent, from })),
    )
    .sort((a, b) => b.at - a.at);
}

/** One more gift on the sender's own list, dropping the oldest past the limit. */
export async function keepSent(orkult: Orkult, viewerId: string, sent: Sent): Promise<void> {
  const mine = readSent((await orkult.getData('viewer', [SENT_KEY]))[viewerId]?.[SENT_KEY]);
  await orkult.setData(SENT_KEY, JSON.stringify([sent, ...mine].slice(0, MOST_KEPT)));
}
