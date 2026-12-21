/** One question: what it asks, three answers in the order shown, and which one is right. */
export type Question = { text: string; options: string[]; answer: number };
export type Quiz = { questions: Question[]; madeAt: number };
/** How a friend did on someone's quiz; one try each. */
export type Result = { score: number; total: number; at: number };

export const QUESTIONS = 5;
export const OPTIONS = 3;
export const MOST_TEXT = 60;

/** The owner's quiz, under their own key. */
export const QUIZ_KEY = 'quiz';
/** A friend's result on one person's quiz, under the friend's own key. */
export function resultKey(ownerId: string): string {
  return `resultado.${ownerId}`;
}

/** Questions to start from; the owner may also write their own. */
export const SUGGESTED = [
  'Qual é a minha comida favorita?',
  'Qual é o meu filme preferido?',
  'Em que cidade eu nasci?',
  'Qual é a minha banda preferida?',
  'Qual é o meu time do coração?',
  'Para onde eu mais queria viajar?',
  'Qual é a minha cor preferida?',
  'O que eu faço num domingo de chuva?',
  'Qual é o meu bicho preferido?',
  'Qual é o meu maior medo?',
];

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MOST_TEXT;
}

function isQuestion(value: unknown): value is Question {
  const question = value as Partial<Question> | null;
  return (
    isText(question?.text) &&
    Array.isArray(question.options) &&
    question.options.length === OPTIONS &&
    question.options.every(isText) &&
    Number.isInteger(question.answer) &&
    (question.answer as number) >= 0 &&
    (question.answer as number) < OPTIONS
  );
}

export function isQuiz(value: unknown): value is Quiz {
  const quiz = value as Partial<Quiz> | null;
  return (
    Array.isArray(quiz?.questions) &&
    quiz.questions.length === QUESTIONS &&
    quiz.questions.every(isQuestion) &&
    typeof quiz.madeAt === 'number'
  );
}

export function isResult(value: unknown): value is Result {
  const result = value as Partial<Result> | null;
  return (
    Number.isInteger(result?.score) &&
    Number.isInteger(result?.total) &&
    typeof result?.at === 'number' &&
    (result.score as number) >= 0 &&
    (result.score as number) <= (result.total as number)
  );
}

/** The right answer and the two wrong ones, in an order that does not give it away. */
export function shuffled(right: string, wrong: string[]): Pick<Question, 'options' | 'answer'> {
  const options = [right, ...wrong];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j] as string, options[i] as string];
  }
  return { options, answer: options.indexOf(right) };
}

/** What a score says, from a stranger to a best friend. */
export function verdict({ score, total }: Pick<Result, 'score' | 'total'>): string {
  const share = total ? score / total : 0;
  if (share === 1) return 'Melhor amigo(a)! Acertou tudo.';
  if (share >= 0.6) return 'Conhece muito bem!';
  if (share >= 0.4) return 'Conhece mais ou menos.';
  return 'Precisa conversar mais!';
}
