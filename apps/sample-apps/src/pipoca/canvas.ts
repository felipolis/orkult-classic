import type { Orkult, Person } from '@orkult/app-sdk';
import '../shared/app.css';
import './pipoca.css';
import { type App, firstName, note, personLink, problemOf, startApp } from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import {
  FILMS_KEY,
  type Film,
  MOST_FILMS,
  MOST_TITLE,
  readFilms,
  sameTitle,
  starsOf,
} from './films.ts';

/** The friends' latest seen films shown at most. */
const FRIENDS_SHOWN = 15;

const app = startApp();
if (app) void open(app);

/** One's films, to add and change, and what friends saw; on another's page, theirs. */
async function open(app: App, message?: HTMLElement): Promise<void> {
  const { orkult, root } = app;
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
    const seen = films.filter((film) => film.status === 'seen');
    const wanted = films.filter((film) => film.status === 'want');
    const save = own ? (next: Film[], done: string) => void saveFilms(app, next, done) : null;

    show(
      root,
      h('h1', {}, own ? 'Pipoca' : `Os filmes de ${firstName(owner)}`),
      message,
      own && viewer.hasApp && addForm(app, films),
      h('h2', {}, `Já ${own ? 'vi' : 'viu'} (${seen.length})`),
      filmList(
        seen,
        films,
        save,
        own ? 'Nenhum filme ainda. Qual foi o último que você viu?' : 'Nenhum filme ainda.',
      ),
      h('h2', {}, `${own ? 'Quero' : 'Quer'} ver (${wanted.length})`),
      filmList(wanted, films, save, 'Nenhum filme na lista.'),
      own && (await friendsFilms(orkult)),
    );
  } catch (error) {
    show(root, h('h1', {}, 'Pipoca'), note(problemOf(error), true));
  }
}

async function saveFilms(app: App, films: Film[], done: string): Promise<void> {
  try {
    await app.orkult.setData(FILMS_KEY, JSON.stringify(films));
    await open(app, note(done));
  } catch (error) {
    await open(app, note(problemOf(error), true));
  }
}

/** The title, whether it was seen or is to see, and the stars of one seen. */
function addForm(app: App, films: Film[]): HTMLElement {
  const problem = h('div');
  const stars = h(
    'select',
    { attrs: { name: 'stars', 'aria-label': 'Estrelas' } },
    ...[5, 4, 3, 2, 1].map((n) => h('option', { attrs: { value: String(n) } }, starsOf(n))),
  );
  const form = h(
    'form',
    {
      className: 'add',
      on: {
        change: () => {
          stars.disabled = new FormData(form).get('status') === 'want';
        },
        submit: (event) => {
          event.preventDefault();
          const fields = new FormData(form);
          const title = String(fields.get('title') ?? '')
            .trim()
            .slice(0, MOST_TITLE);
          const status = fields.get('status') === 'want' ? 'want' : 'seen';
          if (!title) {
            show(problem, note('Escreva o nome do filme.', true));
            return;
          }
          if (films.length >= MOST_FILMS && !films.some((film) => sameTitle(film.title, title))) {
            show(problem, note(`Cabem ${MOST_FILMS} filmes: tire algum antes.`, true));
            return;
          }
          const film: Film = {
            title,
            status,
            stars: status === 'seen' ? Number(stars.value) : 0,
            at: Date.now(),
          };
          const next = [film, ...films.filter((other) => !sameTitle(other.title, title))];
          void (async () => {
            await saveFilms(app, next, `“${title}” está na sua lista.`);
            // An update only for a film seen and rated; the day's limit or updates turned off change nothing.
            if (film.status === 'seen') {
              await app.orkult
                .postActivity(`deu ${starsOf(film.stars)} para “${title}”`)
                .catch(() => undefined);
            }
          })();
        },
      },
    },
    h('input', {
      attrs: {
        type: 'text',
        name: 'title',
        maxlength: String(MOST_TITLE),
        placeholder: 'Nome do filme',
        'aria-label': 'Nome do filme',
      },
    }),
    h(
      'label',
      {},
      h('input', { attrs: { type: 'radio', name: 'status', value: 'seen', checked: '' } }),
      ' já vi',
    ),
    h(
      'label',
      {},
      h('input', { attrs: { type: 'radio', name: 'status', value: 'want' } }),
      ' quero ver',
    ),
    stars,
    h('button', { className: 'button', attrs: { type: 'submit' } }, 'anotar'),
  );
  return h('div', {}, problem, form);
}

/** Films with their stars; the owner may take one out, or mark one to see as seen. */
function filmList(
  shown: Film[],
  films: Film[],
  save: ((next: Film[], done: string) => void) | null,
  empty: string,
): HTMLElement {
  if (shown.length === 0) return h('p', { className: 'muted' }, empty);
  return h(
    'ul',
    { className: 'rows films' },
    ...shown.map((film) => {
      const rest = films.filter((other) => other !== film);
      const seenStars = h(
        'select',
        { attrs: { 'aria-label': `Estrelas para ${film.title}` } },
        ...[5, 4, 3, 2, 1].map((n) => h('option', { attrs: { value: String(n) } }, starsOf(n))),
      );
      return h(
        'li',
        {},
        h('span', { className: 'title' }, film.title),
        film.status === 'seen' &&
          h(
            'span',
            { className: 'stars', attrs: { 'aria-label': `${film.stars} de 5 estrelas` } },
            starsOf(film.stars),
          ),
        save &&
          film.status === 'want' &&
          h(
            'span',
            { className: 'actions' },
            seenStars,
            h(
              'button',
              {
                className: 'link-button',
                attrs: { type: 'button' },
                on: {
                  click: () =>
                    save(
                      [
                        { ...film, status: 'seen', stars: Number(seenStars.value), at: Date.now() },
                        ...rest,
                      ],
                      `Você viu “${film.title}”.`,
                    ),
                },
              },
              'vi!',
            ),
          ),
        save &&
          h(
            'button',
            {
              className: 'link-button remove',
              attrs: { type: 'button' },
              on: { click: () => save(rest, `“${film.title}” saiu da lista.`) },
            },
            'tirar',
          ),
      );
    }),
  );
}

/** The newest films friends saw, whoever saw them. */
async function friendsFilms(orkult: Orkult): Promise<HTMLElement> {
  const [friends, data] = await Promise.all([
    orkult.people('viewerFriends'),
    orkult.getData('viewerFriends', [FILMS_KEY]),
  ]);
  const latest = friends
    .flatMap((friend: Person) =>
      readFilms(data[friend.userId]?.[FILMS_KEY])
        .filter((film) => film.status === 'seen')
        .map((film) => ({ friend, film })),
    )
    .sort((a, b) => b.film.at - a.film.at)
    .slice(0, FRIENDS_SHOWN);
  return h(
    'section',
    {},
    h('h2', {}, 'O que os seus amigos andam vendo'),
    latest.length === 0
      ? h('p', { className: 'muted' }, 'Nenhum amigo anotou filmes ainda.')
      : h(
          'ul',
          { className: 'rows films' },
          ...latest.map(({ friend, film }) =>
            h(
              'li',
              {},
              h(
                'span',
                { className: 'title' },
                personLink(orkult, friend),
                ' viu ',
                h('strong', {}, film.title),
              ),
              h('span', { className: 'stars' }, starsOf(film.stars)),
            ),
          ),
        ),
  );
}
