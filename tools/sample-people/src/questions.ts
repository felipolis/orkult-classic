import { questions } from './services.ts';

type SampleQuestion = {
  from: string;
  text: string;
  label: string;
  /** Only these friends; none asks among all of them. */
  to?: string[];
  answers: { from: string; text: string; thanked?: boolean }[];
};

/** Alice has some answered and one to answer; Ben has one of each kind. */
const sampleQuestions: SampleQuestion[] = [
  {
    from: 'alice',
    text: 'Does anyone know a good restaurant for a birthday dinner? About ten people.',
    label: 'food',
    answers: [
      { from: 'ben', text: 'The Italian place by the station. [b]Book early![/b]', thanked: true },
      { from: 'grace', text: 'We had ours at a pizzeria near the park, everyone loved it [:)]' },
    ],
  },
  {
    from: 'alice',
    text: 'Shall we throw Daniel a surprise party?',
    label: 'parties',
    to: ['ben', 'chloe'],
    answers: [{ from: 'chloe', text: 'Yes! I can bring the cake.' }],
  },
  {
    from: 'ben',
    text: 'Which camera should I buy to start with?',
    label: 'photos',
    to: ['alice'],
    answers: [],
  },
];

/** "Pergunte aos amigos". Once Alice has asked anything, they were all asked before. */
export async function addQuestions(id: (key: string) => string): Promise<void> {
  const asked = await questions.listQuestions({
    askerId: id('alice'),
    viewerId: id('alice'),
    page: 1,
  });
  if (asked.total > 0) return;
  for (const { from, text, label, to = [], answers } of sampleQuestions) {
    const { outcome } = await questions.ask({
      askerId: id(from),
      text,
      label,
      friendIds: to.map(id),
    });
    if (outcome?.$case !== 'questionId') throw new Error(`${from} could not ask: ${text}`);
    for (const answer of answers) {
      const { denial } = await questions.answerQuestion({
        authorId: id(answer.from),
        questionId: outcome.value,
        text: answer.text,
      });
      if (denial !== undefined) throw new Error(`${answer.from} could not answer: ${text}`);
    }
    const thanked = answers.filter((answer) => answer.thanked).map((answer) => id(answer.from));
    if (thanked.length === 0) continue;
    const { questions: list } = await questions.listQuestions({
      askerId: id(from),
      viewerId: id(from),
      page: 1,
    });
    const mine = list.find((question) => question.id === outcome.value);
    for (const { id: answerId, authorId } of mine?.answers ?? []) {
      if (thanked.includes(authorId)) {
        await questions.thank({ askerId: id(from), answerId, thanked: true });
      }
    }
  }
}
