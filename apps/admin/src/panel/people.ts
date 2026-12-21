import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import { profiles } from '../server/services.ts';

/**
 * The cards of these people, by id. A removed account has none: the panel shows its number,
 * which is also what the record keeps.
 */
export async function cardsById(ids: string[]): Promise<Map<string, Card>> {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length === 0) return new Map();
  const { cards } = await profiles().getCards({ userIds: wanted });
  return new Map(cards.map((card) => [card.userId, card]));
}

export function nameOf(cards: Map<string, Card>, id: string): string {
  if (!id) return '—';
  const card = cards.get(id);
  return card ? `${card.firstName} ${card.lastName}`.trim() : `conta ${id}`;
}
