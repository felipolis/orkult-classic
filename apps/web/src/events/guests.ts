import { type Guest, GuestAnswer } from '@orkult/contracts/events';

/** In the order the column of an event shows them. */
export const ANSWER_NAMES = ['yes', 'maybe', 'no', 'none'] as const;
export type AnswerName = (typeof ANSWER_NAMES)[number];

export function answerName(answer: GuestAnswer): AnswerName {
  switch (answer) {
    case GuestAnswer.GUEST_ANSWER_YES:
      return 'yes';
    case GuestAnswer.GUEST_ANSWER_MAYBE:
      return 'maybe';
    case GuestAnswer.GUEST_ANSWER_NO:
      return 'no';
    default:
      return 'none';
  }
}

/** The ids of the guests who gave this answer, in the order they came. */
export function idsWhoAnswered(guests: Guest[], name: AnswerName): string[] {
  return guests.flatMap(({ userId, answer }) => (answerName(answer) === name ? [userId] : []));
}
