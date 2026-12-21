import type { Orkult, Person } from '@orkult/app-sdk';
import '../shared/app.css';
import './mimos.css';
import { type App, firstName, note, personLink, problemOf, startApp } from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import { friendPicker } from '../shared/friend-picker.ts';
import {
  GIFTS,
  type Gift,
  giftOf,
  keepSent,
  MOST_NOTE,
  pictureOf,
  type Received,
  receivedBy,
  SENT_KEY,
} from './gifts.ts';

const app = startApp();
if (app) void open(app);

/** One's own gifts and sending them; on someone else's page, theirs and sending them one. */
async function open(app: App, message?: HTMLElement): Promise<void> {
  const { orkult, root } = app;
  try {
    const [[viewer], [owner], ownerFriends, viewerFriends] = await Promise.all([
      orkult.people('viewer'),
      orkult.people('owner'),
      orkult.people('ownerFriends'),
      orkult.people('viewerFriends'),
    ]);
    if (!viewer || !owner) throw new Error('No viewer or owner');
    const own = viewer.userId === owner.userId;
    const data = await orkult.getData('ownerFriends', [SENT_KEY]);
    const received = receivedBy(owner.userId, ownerFriends, data);
    const sendTo = own ? null : viewerFriends.find((friend) => friend.userId === owner.userId);
    const sender = h('div', { className: 'sender' });

    show(
      root,
      h('h1', {}, own ? 'Mimos' : `Mimos de ${firstName(owner)}`),
      message,
      own || sendTo ? sender : null,
      h(
        'h2',
        {},
        `${own ? 'Mimos que você ganhou' : `Mimos que ${firstName(owner)} ganhou`} (${received.length})`,
      ),
      receivedGrid(orkult, received, own),
    );
    if (own) senderFor(app, viewer, viewerFriends, sender, null);
    else if (sendTo) senderFor(app, viewer, viewerFriends, sender, sendTo);
  } catch (error) {
    show(root, h('h1', {}, 'Mimos'), note(problemOf(error), true));
  }
}

/** Choose the gift, then the friend (unless it is for the page's owner), then a few words. */
function senderFor(
  app: App,
  viewer: Person,
  friends: Person[],
  into: HTMLElement,
  to: Person | null,
): void {
  const { orkult } = app;
  const problem = h('div');
  if (!viewer.hasApp) {
    show(
      into,
      note('Para mandar um mimo, adicione o Mimos pelo diretório de aplicativos do orkult.'),
    );
    return;
  }
  let gift: Gift | undefined;
  const words = h('textarea', {
    attrs: {
      name: 'note',
      maxlength: String(MOST_NOTE),
      rows: '2',
      placeholder: 'Escreva um recadinho (opcional)',
      'aria-label': 'Recadinho',
    },
  });
  const choose = h(
    'div',
    { className: 'gifts', attrs: { role: 'radiogroup', 'aria-label': 'Escolha o mimo' } },
    ...GIFTS.map((option) =>
      h(
        'label',
        { className: 'gift' },
        h('input', {
          attrs: { type: 'radio', name: 'gift', value: option.id },
          on: {
            change: () => {
              gift = option;
              show(problem);
            },
          },
        }),
        h('img', { attrs: { src: pictureOf(option), alt: '', width: '64', height: '64' } }),
        h('span', {}, option.name),
      ),
    ),
  );

  async function send(friend: Person): Promise<void> {
    if (!gift) {
      show(problem, note('Escolha um mimo primeiro.', true));
      return;
    }
    const chosen = gift;
    try {
      await keepSent(orkult, viewer.userId, {
        to: friend.userId,
        gift: chosen.id,
        note: words.value.trim().slice(0, MOST_NOTE),
        at: Date.now(),
      });
    } catch (error) {
      show(problem, note(problemOf(error), true));
      return;
    }
    // The gift is given already; the message only tells them, and they may change or skip it.
    await orkult
      .sendMessage({
        recipientIds: [friend.userId],
        title: 'Você ganhou um mimo!',
        body: `Te mandei ${chosen.name} pelo Mimos. Passa no seu perfil para ver!`,
      })
      .catch(() => undefined);
    if (!to)
      await orkult
        .postActivity(`mandou ${chosen.name} para ${firstName(friend)}`)
        .catch(() => undefined);
    await open(app, note(`Você mandou ${chosen.name} para ${firstName(friend)}.`));
  }

  show(
    into,
    h('h2', {}, to ? `Mandar um mimo para ${firstName(to)}` : 'Mandar um mimo'),
    problem,
    choose,
    h('div', { className: 'field' }, words),
    to
      ? h(
          'div',
          { className: 'actions' },
          h(
            'button',
            { className: 'button', attrs: { type: 'button' }, on: { click: () => void send(to) } },
            'mandar',
          ),
        )
      : h(
          'div',
          {},
          h('p', { className: 'step' }, 'Para quem?'),
          friendPicker({
            friends,
            most: 1,
            action: 'mandar',
            onPick: ([friend]) => {
              if (friend) void send(friend);
            },
          }),
        ),
  );
}

function receivedGrid(orkult: Orkult, received: Received[], own: boolean): HTMLElement {
  if (received.length === 0) {
    return h(
      'p',
      { className: 'muted' },
      own ? 'Você ainda não ganhou nenhum mimo.' : 'Nenhum mimo ainda. Que tal mandar o primeiro?',
    );
  }
  const day = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
  return h(
    'ul',
    { className: 'received' },
    ...received.map((sent) => {
      const gift = giftOf(sent.gift);
      return h(
        'li',
        {},
        gift &&
          h('img', { attrs: { src: pictureOf(gift), alt: gift.name, width: '64', height: '64' } }),
        h('span', { className: 'from' }, 'de ', personLink(orkult, sent.from)),
        sent.note && h('q', {}, sent.note),
        h('span', { className: 'muted' }, day.format(sent.at)),
      );
    }),
  );
}
