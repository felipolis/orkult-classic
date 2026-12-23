import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import type { Answer, Question } from '@orkult/contracts/questions';
import { cardsOf } from '@/features/people/person.ts';

/** A question with the cards of everyone in it. */
export type QuestionView = Omit<Question, 'answers' | 'toldIds'> & {
  asker: Card;
  answers: (Answer & { author: Card })[];
  /** Who was told of it; only on the asker's own page. */
  told: Card[];
};

/** Leaves out whoever has no profile any more. */
export async function viewsOf(list: Question[]): Promise<QuestionView[]> {
  const ids = list.flatMap(({ askerId, answers, toldIds }) => [
    askerId,
    ...answers.map(({ authorId }) => authorId),
    ...toldIds,
  ]);
  const cards = new Map((await cardsOf([...new Set(ids)])).map((card) => [card.userId, card]));
  return list.flatMap(({ answers, toldIds, ...question }) => {
    const asker = cards.get(question.askerId);
    if (!asker) return [];
    return [
      {
        ...question,
        asker,
        answers: answers.flatMap((answer) => {
          const author = cards.get(answer.authorId);
          return author ? [{ ...answer, author }] : [];
        }),
        told: toldIds.flatMap((id) => cards.get(id) ?? []),
      },
    ];
  });
}
