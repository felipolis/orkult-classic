import '../shared/app.css';
import './pipoca.css';
import { canvasButton, firstName, note, problemOf, profileBox, startApp } from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import { FILMS_KEY, readFilms, starsOf } from './films.ts';

/** The latest films seen that fit in the box. */
const SHOWN = 4;

/** The box on a profile: the films the owner saw last, and how many they want to see. */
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
      const films = readFilms(
        (await orkult.getData('owner', [FILMS_KEY]))[owner.userId]?.[FILMS_KEY],
      );
      const seen = films.filter((film) => film.status === 'seen').slice(0, SHOWN);
      const wanted = films.filter((film) => film.status === 'want').length;
      show(
        root,
        profileBox(
          'pipoca',
          seen.length === 0
            ? h(
                'p',
                { className: 'muted' },
                own
                  ? 'Anote o último filme que você viu.'
                  : `${firstName(owner)} ainda não anotou filmes.`,
              )
            : h(
                'ul',
                { className: 'latest' },
                ...seen.map((film) =>
                  h(
                    'li',
                    {},
                    h('span', { className: 'stars' }, starsOf(film.stars)),
                    ' ',
                    film.title,
                  ),
                ),
              ),
          wanted > 0 &&
            h(
              'p',
              { className: 'muted' },
              `${own ? 'Quer' : `${firstName(owner)} quer`} ver ${wanted} ${wanted === 1 ? 'filme' : 'filmes'}.`,
            ),
          canvasButton(orkult, own ? 'anotar filmes' : 'ver todos os filmes'),
        ),
      );
    } catch (error) {
      show(root, note(problemOf(error), true));
    }
  })();
}
