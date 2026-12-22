import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import { profiles, staffService } from '../server/services.ts';

/** Perfil gives at most this many cards a call. */
const CARDS_PER_CALL = 100;

/** How the record keeps who acted with an account of Orkult, before Equipe existed. */
const OLD_STAFF_ID = /^0{8}-0{4}-0{4}-([0-9a-f]{4}-[0-9a-f]{12})$/;

/**
 * The cards of these people of Orkult, by id. A removed account has none: the panel shows its
 * number.
 */
export async function cardsById(ids: string[]): Promise<Map<string, Card>> {
  const wanted = [...new Set(ids.filter(Boolean))];
  const calls = [];
  for (let start = 0; start < wanted.length; start += CARDS_PER_CALL) {
    calls.push(profiles().getCards({ userIds: wanted.slice(start, start + CARDS_PER_CALL) }));
  }
  const cards = (await Promise.all(calls)).flatMap((answer) => answer.cards);
  return new Map(cards.map((card) => [card.userId, card]));
}

export function nameOf(cards: Map<string, Card>, id: string): string {
  if (!id) return '—';
  const card = cards.get(id);
  return card ? `${card.firstName} ${card.lastName}`.trim() : `conta ${id}`;
}

/** The names of these people of the staff, by id, even of who was removed. */
export async function staffById(ids: string[]): Promise<Map<string, string>> {
  // Equipe never had the old ones: it would refuse the whole question.
  const memberIds = [...new Set(ids.filter((id) => id && !OLD_STAFF_ID.test(id)))];
  if (memberIds.length === 0) return new Map();
  const { names } = await staffService().getNames({ memberIds });
  return new Map(names.map(({ memberId, name }) => [memberId, name]));
}

export function staffNameOf(names: Map<string, string>, id: string): string {
  const old = OLD_STAFF_ID.exec(id)?.[1];
  return names.get(id) ?? (old ? `conta ${BigInt(`0x${old.replace('-', '')}`)} do orkult` : '—');
}
