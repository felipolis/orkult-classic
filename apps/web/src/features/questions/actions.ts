'use server';

import { AnswerDenial, AskDenial } from '@orkult/contracts/questions';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { questions } from '@/server/questions.ts';
import { askedLink, questionsLink } from './links.ts';

// Who asks, answers, thanks or removes is always whoever is signed in, never someone the form names.

export type AskFormState = {
  error?: 'empty' | 'tooLong' | 'nobody' | 'nobodyChosen' | 'tooManyToday' | 'refused';
};
export type AnswerFormState = {
  error?: 'empty' | 'tooLong' | 'noQuestion' | 'alreadyAnswered' | 'enough';
  typed?: string;
};

/** A denial this site does not know yet reads as the plainest one. */
const ASK_ERRORS: Partial<Record<AskDenial, AskFormState['error']>> = {
  [AskDenial.ASK_DENIAL_EMPTY]: 'empty',
  [AskDenial.ASK_DENIAL_TOO_LONG]: 'tooLong',
  [AskDenial.ASK_DENIAL_LABEL_TOO_LONG]: 'tooLong',
  [AskDenial.ASK_DENIAL_NOBODY]: 'nobody',
  [AskDenial.ASK_DENIAL_TOO_MANY_TODAY]: 'tooManyToday',
};
const ANSWER_ERRORS: Partial<Record<AnswerDenial, AnswerFormState['error']>> = {
  [AnswerDenial.ANSWER_DENIAL_EMPTY]: 'empty',
  [AnswerDenial.ANSWER_DENIAL_TOO_LONG]: 'tooLong',
  [AnswerDenial.ANSWER_DENIAL_ALREADY_ANSWERED]: 'alreadyAnswered',
  [AnswerDenial.ANSWER_DENIAL_ENOUGH]: 'enough',
};

export async function askFriends(_: AskFormState, form: FormData): Promise<AskFormState> {
  const { account } = await requirePerson();
  const friendIds = readAll(form, 'friend');
  const among = read(form, 'to') === 'among';
  // Only said plainly does a question go to every friend: one meant for a few never slips there.
  if (!among && friendIds.length === 0) return { error: 'nobodyChosen' };
  const { outcome } = await unlessInvalid(
    questions().ask({
      askerId: account.userId,
      text: read(form, 'text'),
      label: read(form, 'label'),
      friendIds: among ? [] : friendIds,
    }),
    { outcome: undefined },
  );
  if (outcome?.$case !== 'questionId') {
    return { error: (outcome && ASK_ERRORS[outcome.value]) ?? 'refused' };
  }
  redirect(askedLink(outcome.value));
}

export async function answerQuestion(_: AnswerFormState, form: FormData): Promise<AnswerFormState> {
  const { account } = await requirePerson();
  const typed = read(form, 'text');
  // A forged id is a question that does not exist.
  const { denial } = await unlessInvalid(
    questions().answerQuestion({
      authorId: account.userId,
      questionId: read(form, 'id'),
      text: typed,
    }),
    { denial: AnswerDenial.ANSWER_DENIAL_NO_QUESTION },
  );
  if (denial !== undefined) return { error: ANSWER_ERRORS[denial] ?? 'noQuestion', typed };
  redirect(backOf(form));
}

/** "não responder": it leaves the list, and the asker is not told. */
export async function skipQuestion(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const questionId = read(form, 'id');
  await unlessInvalid(questions().skipQuestion({ userId: account.userId, questionId }), undefined);
  redirect(questionsLink());
}

/** "obrigado!", or taking it back. */
export async function thankAnswer(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    questions().thank({
      askerId: account.userId,
      answerId: read(form, 'id'),
      thanked: read(form, 'thanked') === 'yes',
    }),
    undefined,
  );
  redirect(backOf(form));
}

export async function removeQuestion(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const questionId = read(form, 'id');
  await unlessInvalid(
    questions().removeQuestion({ askerId: account.userId, questionId }),
    undefined,
  );
  redirect(backOf(form));
}

export async function removeAnswer(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const answerId = read(form, 'id');
  await unlessInvalid(questions().removeAnswer({ userId: account.userId, answerId }), undefined);
  redirect(backOf(form));
}

/** The page of questions the form was on. */
function backOf(form: FormData): string {
  const back = read(form, 'back');
  return back.startsWith('/questions') ? back : questionsLink();
}
