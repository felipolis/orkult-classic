import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import { profiles } from '../server/services.ts';

/** Perfil gives at most this many cards a call. */
const CARDS_PER_CALL = 100;

/**
 * The cards of these people, by id. A removed account has none: the panel shows its number,
 * which is also what the record keeps.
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
