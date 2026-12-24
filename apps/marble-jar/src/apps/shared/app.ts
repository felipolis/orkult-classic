import { connect, type Orkult, OrkultError, type Person } from '@orkult/app-sdk';
import { type Child, h, show } from './dom.ts';

/** What a person reads when a call to Orkult did nothing. */
const PROBLEMS: Record<string, string> = {
  expired: 'O aplicativo está sendo aberto de novo. Tente outra vez em um instante.',
  tooBig: 'Não cabe mais nada: apague alguma coisa antes.',
  notAdded: 'Adicione este aplicativo para usar isso.',
  notOwner: 'Só o dono pode fazer isso.',
  turnedOff: 'As atualizações deste aplicativo estão desligadas.',
  tooMany: 'Chega por hoje: tente de novo amanhã.',
  notFriends: 'Só dá para mandar para amigos.',
  notApproved: 'Enquanto a equipe não aprovar o aplicativo, ele não posta nem manda nada.',
  wait: 'Calma: tente de novo daqui a pouco.',
  invalid: 'Isso não deu certo.',
  unavailable: 'O orkult não respondeu. Tente de novo daqui a pouco.',
};

export function problemOf(error: unknown): string {
  return (error instanceof OrkultError && PROBLEMS[error.reason]) || PROBLEMS.invalid || '';
}

/** Orkult as the app sees it, and where on the page the app draws itself. */
export type App = { orkult: Orkult; root: HTMLElement };

/**
 * Connects to the Orkult page around the app, and keeps the frame as tall as the app. Opened
 * anywhere else, the app says so and stops.
 */
export function startApp(): App | null {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('The page has no #app');
  const orkult = connect();
  if (!orkult) {
    show(root, h('p', { className: 'note' }, 'Este aplicativo abre dentro do orkult.'));
    return null;
  }
  // The page's own height, never the frame's: scrollHeight is at least the frame, so a frame
  // measured that way could only grow.
  const page = document.documentElement;
  let asked = 0;
  new ResizeObserver(() => {
    const height = Math.ceil(page.getBoundingClientRect().height);
    if (height === asked) return;
    asked = height;
    orkult.adjustHeight(height).catch(() => undefined);
  }).observe(page);
  return { orkult, root };
}

/** The first name, as a box of 2008 wrote whom it was about. */
export function firstName(person: Pick<Person, 'name'>): string {
  return person.name.split(' ')[0] ?? person.name;
}

/** A person's small photo, or the grey square of someone without one. */
export function photoOf(person: Person, size = 40): HTMLElement {
  if (!person.photoUrl)
    return h('span', {
      className: 'no-photo',
      attrs: { style: `width:${size}px;height:${size}px` },
    });
  return h('img', {
    className: 'photo',
    attrs: { src: person.photoUrl, alt: '', width: String(size), height: String(size) },
  });
}

/** A person's name that takes the whole page to their profile. */
export function personLink(orkult: Orkult, person: Person): HTMLElement {
  return h(
    'a',
    {
      attrs: { href: person.profileUrl },
      on: {
        click: (event) => {
          event.preventDefault();
          orkult.navigateTo({ to: 'profile', userId: person.userId }).catch(() => undefined);
        },
      },
    },
    person.name,
  );
}

/** A line saying how a call went: yellow when done, red when not. */
export function note(text: string, problem = false): HTMLElement {
  return h('p', { className: problem ? 'note problem' : 'note', attrs: { role: 'status' } }, text);
}

/** The value of a key, read as JSON and checked; anything else is the fallback. */
export function parsed<Value>(
  value: string | undefined,
  check: (data: unknown) => data is Value,
  fallback: Value,
): Value {
  if (!value) return fallback;
  try {
    const data: unknown = JSON.parse(value);
    return check(data) ? data : fallback;
  } catch {
    return fallback;
  }
}

/** A box on a profile: the app's picture, and beside it what the app has to say there. */
export function profileBox(app: string, ...children: Child[]): HTMLElement {
  return h(
    'div',
    { className: 'box' },
    h('img', {
      className: 'logo',
      attrs: { src: `/${app}/logo.png`, alt: '', width: '120', height: '60' },
    }),
    h('div', { className: 'box-text' }, ...children),
  );
}

/** The profile box's button that opens the app on its owner's page. */
export function canvasButton(orkult: Orkult, label: string): HTMLElement {
  return h(
    'button',
    {
      className: 'button',
      attrs: { type: 'button' },
      on: { click: () => void orkult.navigateTo({ to: 'canvas' }).catch(() => undefined) },
    },
    label,
  );
}
