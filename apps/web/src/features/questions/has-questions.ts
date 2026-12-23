import 'server-only';
import { requirePerson } from '@/features/people/person.ts';
import { questions } from '@/server/questions.ts';

/** Whether the person signed in may see any question of a friend; no while Recados is away. */
export async function hasQuestions(askerId: string): Promise<boolean> {
  const { account } = await requirePerson();
  return questions()
    .hasQuestions({ askerId, viewerId: account.userId })
    .then(({ any }) => any)
    .catch(() => false);
}
