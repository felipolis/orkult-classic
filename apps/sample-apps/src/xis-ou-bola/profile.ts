import '../shared/app.css';
import './xis-ou-bola.css';
import { canvasButton, firstName, note, problemOf, profileBox, startApp } from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import { gameProblemOf, gameServer } from './api.ts';

/** The box on a profile: the owner's wins, losses and draws, and a button to play. */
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
      const own = viewer.userId === owner.userId;
      const score = await gameServer(orkult)
        .score(owner.userId)
        .catch((error: unknown) => gameProblemOf(error));
      show(
        root,
        profileBox(
          'xis-ou-bola',
          typeof score === 'string'
            ? h('p', { className: 'muted' }, score)
            : h(
                'ul',
                { className: 'tally' },
                h(
                  'li',
                  { className: 'wins' },
                  h('strong', {}, score.wins),
                  score.wins === 1 ? ' vitória' : ' vitórias',
                ),
                h(
                  'li',
                  {},
                  h('strong', {}, score.losses),
                  score.losses === 1 ? ' derrota' : ' derrotas',
                ),
                h(
                  'li',
                  {},
                  h('strong', {}, score.draws),
                  score.draws === 1 ? ' empate' : ' empates',
                ),
              ),
          canvasButton(orkult, own ? 'jogar' : `desafiar ${firstName(owner)}`),
        ),
      );
    } catch (error) {
      show(root, note(problemOf(error), true));
    }
  })();
}
