import '../shared/app.css';
import './quem-me-conhece.css';
import {
  canvasButton,
  firstName,
  note,
  parsed,
  problemOf,
  profileBox,
  startApp,
} from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import { isQuiz, isResult, QUIZ_KEY, resultKey, verdict } from './quiz.ts';

/** The box on a profile: to answer, how one did, or how many answered the owner's quiz. */
const app = startApp();
if (app) {
  const { orkult, root } = app;
  void (async () => {
    try {
      const [[viewer], [owner]] = await Promise.all([
        orkult.people('viewer'),
        orkult.people('owner'),
      ]);
      if (!viewer || !owner) throw new Error('No viewer or owner');
      const key = resultKey(owner.userId);
      const [quizData, mine, friendsData] = await Promise.all([
        orkult.getData('owner', [QUIZ_KEY]),
        orkult.getData('viewer', [key]),
        orkult.getData('ownerFriends', [key]),
      ]);
      const quiz = parsed(quizData[owner.userId]?.[QUIZ_KEY], isQuiz, null);
      const own = viewer.userId === owner.userId;
      const answered = Object.values(friendsData).filter((values) =>
        parsed(values[key], isResult, null),
      ).length;
      const result = own ? null : parsed(mine[viewer.userId]?.[key], isResult, null);
      const go = (label: string) => canvasButton(orkult, label);

      const body = (() => {
        if (!quiz) {
          return own
            ? [
                h('p', {}, 'Faça um quiz sobre você e descubra quem te conhece de verdade.'),
                go('criar meu quiz'),
              ]
            : [h('p', {}, `${firstName(owner)} ainda não fez o quiz.`)];
        }
        if (own) {
          return [h('p', {}, answeredLine(answered)), go('ver o ranking')];
        }
        if (result) {
          return [
            h('p', { className: 'big' }, `Você acertou ${result.score} de ${result.total}`),
            h('p', { className: 'muted' }, verdict(result)),
          ];
        }
        return [
          h(
            'p',
            {},
            `Quanto você conhece ${firstName(owner)}? São ${quiz.questions.length} perguntas.`,
          ),
          go('responder o quiz'),
        ];
      })();
      show(root, profileBox('quem-me-conhece', ...body));
    } catch (error) {
      show(root, note(problemOf(error), true));
    }
  })();
}

/** How many friends answered the owner's quiz, in words. */
function answeredLine(answered: number): string {
  if (answered === 0) return 'Nenhum amigo respondeu ao seu quiz ainda.';
  return answered === 1
    ? '1 amigo respondeu ao seu quiz.'
    : `${answered} amigos responderam ao seu quiz.`;
}
