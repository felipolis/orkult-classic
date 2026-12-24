import {
  FRIENDS_TOLD,
  MAX_ANSWERS,
  QUESTIONS_PER_DAY,
  suggestLabels,
} from '@orkult/contracts/question-rules';
import { AnswerDenial, AskDenial, type Question } from '@orkult/contracts/questions';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startScraps, type TestScraps } from './support/scraps.js';

const READ_WITHIN_MS = 30_000;

let testScraps: TestScraps;

beforeAll(async () => {
  testScraps = await startScraps();
}, 240_000);

afterAll(async () => {
  await testScraps?.stop();
});

/** Someone and this many friends of theirs, new to the test. */
function withFriends(count: number): [string, ...string[]] {
  const person = testScraps.newPerson();
  const friends = Array.from({ length: count }, () => testScraps.newPerson());
  for (const friend of friends) testScraps.befriend(person, friend);
  return [person, ...friends];
}

async function ask(askerId: string, text: string, friendIds: string[] = [], label = '') {
  const { outcome } = await testScraps.questions.ask({ askerId, text, label, friendIds });
  if (outcome?.$case !== 'questionId') throw new Error(`not asked: ${JSON.stringify(outcome)}`);
  return outcome.value;
}

const answer = async (authorId: string, questionId: string, text = 'sei sim') =>
  (await testScraps.questions.answerQuestion({ authorId, questionId, text })).denial;

async function seenBy(viewerId: string, askerId: string): Promise<Question[]> {
  return (await testScraps.questions.listQuestions({ askerId, viewerId, page: 1 })).questions;
}

const waitingFor = async (userId: string) =>
  (await testScraps.questions.listToAnswer({ userId })).questions.map(({ id }) => id);

test('the labels come from the words of the question', () => {
  expect(suggestLabels('Alguém conhece um bom RESTAURANTE para jantar?')).toEqual(['food']);
  expect(suggestLabels('Quais filmes e livros vocês indicam?')).toEqual(['movies', 'books']);
  expect(suggestLabels('Tudo bem com vocês?')).toEqual([]);
});

test('among friends: any friend sees it and answers; the asker reads, thanks and is told', async () => {
  const [ana, bia, caio] = withFriends(2) as [string, string, string];
  const id = await ask(ana, ' Onde [b]comer[/b] <i>bem</i>? ', [], 'Comida');
  expect(await waitingFor(bia)).toEqual([id]);
  expect(await testScraps.questions.countNews({ userId: bia })).toEqual({
    toAnswer: 1,
    newAnswers: 0,
  });
  expect(await testScraps.liveNotices(bia)).toBe(1);

  expect(await answer(bia, id, 'No [i]Bar do Zé[/i]')).toBeUndefined();
  expect(await waitingFor(bia)).toEqual([]);
  expect(await testScraps.liveNotices(ana)).toBe(1);
  expect((await testScraps.questions.countNews({ userId: ana })).newAnswers).toBe(1);

  const [mine] = await seenBy(ana, ana);
  expect(mine).toMatchObject({
    label: 'Comida',
    amongFriends: true,
    html: 'Onde <b>comer</b> &lt;i&gt;bem&lt;/i&gt;?',
    answers: [{ authorId: bia, html: 'No <i>Bar do Zé</i>', fresh: true, thanked: false }],
  });
  expect(mine?.toldIds.toSorted()).toEqual([bia, caio].toSorted());
  // Read now.
  expect((await testScraps.questions.countNews({ userId: ana })).newAnswers).toBe(0);
  expect((await seenBy(ana, ana))[0]?.answers[0]?.fresh).toBe(false);

  const answerId = mine?.answers[0]?.id ?? '';
  // Only the asker thanks.
  await testScraps.questions.thank({ askerId: caio, answerId, thanked: true });
  expect((await seenBy(caio, ana))[0]?.answers[0]?.thanked).toBe(false);
  await testScraps.questions.thank({ askerId: ana, answerId, thanked: true });
  const [theirs] = await seenBy(caio, ana);
  expect(theirs?.answers[0]?.thanked).toBe(true);
  // Who was told is the asker's to know.
  expect(theirs?.toldIds).toEqual([]);
});

test('asked to chosen friends, nobody else learns of it', async () => {
  const [ana, bia, caio] = withFriends(2) as [string, string, string];
  const stranger = testScraps.newPerson();
  const id = await ask(ana, 'Vamos fazer uma festa surpresa?', [bia, stranger]);
  expect(await waitingFor(bia)).toEqual([id]);
  expect(await seenBy(bia, ana)).toHaveLength(1);
  for (const other of [caio, stranger]) {
    expect(await seenBy(other, ana)).toEqual([]);
    expect(await waitingFor(other)).toEqual([]);
    expect((await testScraps.questions.hasQuestions({ askerId: ana, viewerId: other })).any).toBe(
      false,
    );
    expect(await answer(other, id)).toBe(AnswerDenial.ANSWER_DENIAL_NO_QUESTION);
  }
  expect((await testScraps.questions.hasQuestions({ askerId: ana, viewerId: bia })).any).toBe(true);
  expect((await seenBy(ana, ana))[0]?.toldIds).toEqual([bia]);
});

test('of many friends, those who know the subject are told; the others still see it', async () => {
  const [ana, ...friends] = withFriends(FRIENDS_TOLD * 3);
  const [expert, fan] = friends as [string, string];
  const first = await ask(ana, 'Que filme eu vejo?', [expert], 'Cinema');
  await answer(expert, first);
  const answerId = (await seenBy(ana, ana))[0]?.answers[0]?.id ?? '';
  await testScraps.questions.thank({ askerId: ana, answerId, thanked: true });
  testScraps.likes(fan, 'filme');

  await ask(ana, 'Qual o melhor filme do ano?', [], 'cinéma');
  const [asked] = await seenBy(ana, ana);
  expect(asked?.toldIds).toHaveLength(FRIENDS_TOLD);
  expect(asked?.toldIds).toEqual(expect.arrayContaining([expert, fan]));
  const untold = friends.find((id) => !asked?.toldIds.includes(id)) ?? '';
  expect(await waitingFor(untold)).toEqual([]);
  expect(await answer(untold, asked?.id ?? '')).toBeUndefined();
});

test('someone the asker ignores answers without finding out, and nobody else reads it', async () => {
  const [ana, bia, caio] = withFriends(2) as [string, string, string];
  testScraps.ignore(ana, bia);
  const id = await ask(ana, 'Alguém tem um violão?');
  expect(await waitingFor(bia)).toEqual([]);
  expect(await answer(bia, id)).toBeUndefined();
  expect((await seenBy(bia, ana))[0]?.answers).toHaveLength(1);
  expect((await seenBy(ana, ana))[0]?.answers).toEqual([]);
  expect((await seenBy(caio, ana))[0]?.answers).toEqual([]);
  expect((await testScraps.questions.countNews({ userId: ana })).newAnswers).toBe(0);
  expect(await testScraps.liveNotices(ana)).toBe(0);
});

test('a friendship that ended closes the questions', async () => {
  const [ana, bia] = withFriends(1) as [string, string];
  const id = await ask(ana, 'Quem vem no sábado?');
  testScraps.unfriend(ana, bia);
  expect(await seenBy(bia, ana)).toEqual([]);
  expect(await waitingFor(bia)).toEqual([]);
  expect(await answer(bia, id)).toBe(AnswerDenial.ANSWER_DENIAL_NO_QUESTION);
});

test('skipping, and removing only what is yours', async () => {
  const [ana, bia, caio] = withFriends(2) as [string, string, string];
  const id = await ask(ana, 'Dica de pizza?');
  await testScraps.questions.skipQuestion({ userId: caio, questionId: id });
  expect(await waitingFor(caio)).toEqual([]);
  await answer(bia, id);
  const answerId = (await seenBy(ana, ana))[0]?.answers[0]?.id ?? '';

  await testScraps.questions.removeAnswer({ userId: caio, answerId });
  await testScraps.questions.removeQuestion({ askerId: bia, questionId: id });
  expect((await seenBy(ana, ana))[0]?.answers).toHaveLength(1);
  await testScraps.questions.removeAnswer({ userId: bia, answerId });
  expect((await seenBy(ana, ana))[0]?.answers).toEqual([]);
  await testScraps.questions.removeQuestion({ askerId: ana, questionId: id });
  expect(await seenBy(ana, ana)).toEqual([]);
});

test('what is refused: empty, too long, nobody to ask, and too many in a day', async () => {
  const [ana, bia] = withFriends(1) as [string, string];
  const denied = async (askerId: string, text: string, label = '', friendIds: string[] = []) =>
    (await testScraps.questions.ask({ askerId, text, label, friendIds })).outcome?.value;
  expect(await denied(ana, '  ')).toBe(AskDenial.ASK_DENIAL_EMPTY);
  expect(await denied(ana, 'a'.repeat(1_025))).toBe(AskDenial.ASK_DENIAL_TOO_LONG);
  expect(await denied(ana, 'oi?', 'a'.repeat(41))).toBe(AskDenial.ASK_DENIAL_LABEL_TOO_LONG);
  expect(await denied(ana, 'oi?', '', [testScraps.newPerson()])).toBe(AskDenial.ASK_DENIAL_NOBODY);
  expect(await denied(testScraps.newPerson(), 'oi?')).toBe(AskDenial.ASK_DENIAL_NOBODY);

  // All at once: exactly as many as a day allows.
  const outcomes = await Promise.all(
    Array.from({ length: QUESTIONS_PER_DAY + 5 }, () => denied(ana, 'E agora?')),
  );
  expect(outcomes.filter((each) => each === AskDenial.ASK_DENIAL_TOO_MANY_TODAY)).toHaveLength(5);
  expect(
    (await testScraps.questions.listQuestions({ askerId: ana, viewerId: bia, page: 2 })).total,
  ).toBe(QUESTIONS_PER_DAY);
});

test('the same answer sent many times at once is kept once', async () => {
  const [ana, bia] = withFriends(1) as [string, string];
  const id = await ask(ana, 'Que horas são?');
  const denials = await Promise.all(Array.from({ length: 6 }, () => answer(bia, id)));
  expect(denials.filter((denial) => denial === undefined)).toHaveLength(1);
  expect((await seenBy(ana, ana))[0]?.answers).toHaveLength(1);
});

test('answers sent at once by many friends stop at the most a question keeps', async () => {
  const [ana, ...friends] = withFriends(MAX_ANSWERS + 5);
  const id = await ask(ana, 'Quem topa um churrasco?');
  const denials = await Promise.all(friends.map((friend) => answer(friend, id)));
  expect(denials.filter((denial) => denial === AnswerDenial.ANSWER_DENIAL_ENOUGH)).toHaveLength(5);
  expect((await seenBy(ana, ana))[0]?.answers).toHaveLength(MAX_ANSWERS);
});

test('someone who leaves takes their questions and answers', async () => {
  const [ana, bia] = withFriends(1) as [string, string];
  const hers = await ask(ana, 'Pergunta da Ana?');
  const theirs = await ask(bia, 'Pergunta da Bia?');
  await answer(bia, hers);
  await answer(ana, theirs);
  await testScraps.deleteAccount(ana);
  await vi.waitFor(
    async () => {
      const [mine] = await seenBy(bia, bia);
      expect(mine?.answers).toEqual([]);
      expect(mine?.toldIds).toEqual([]);
    },
    { timeout: READ_WITHIN_MS, interval: 200 },
  );
  expect(await seenBy(bia, ana)).toEqual([]);
  // Amigos may still not know: nobody is left to be told.
  const { outcome } = await testScraps.questions.ask({
    askerId: bia,
    text: 'Cadê a Ana?',
    label: '',
    friendIds: [ana],
  });
  expect(outcome?.value).toBe(AskDenial.ASK_DENIAL_NOBODY);
}, 60_000);
