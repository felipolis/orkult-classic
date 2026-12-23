import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import type { Testimonial } from '@orkult/contracts/testimonials';
import { cardsOf } from '@/features/people/person.ts';

/** A testimonial with the card of who it is about and of who wrote it. */
export type TestimonialView = Testimonial & { author: Card; owner: Card };

/** Leaves out the ones whose author or owner has no profile any more. */
export async function viewsOf(list: Testimonial[]): Promise<TestimonialView[]> {
  const ids = [...new Set(list.flatMap(({ authorId, ownerId }) => [authorId, ownerId]))];
  const cards = new Map((await cardsOf(ids)).map((card) => [card.userId, card]));
  return list.flatMap((testimonial) => {
    const author = cards.get(testimonial.authorId);
    const owner = cards.get(testimonial.ownerId);
    return author && owner ? [{ ...testimonial, author, owner }] : [];
  });
}
