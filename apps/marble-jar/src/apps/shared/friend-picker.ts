import type { Person } from '@orkult/app-sdk';
import { photoOf } from './app.ts';
import { h } from './dom.ts';

type PickerOptions = {
  friends: Person[];
  /** One friend (a game, a gift) or several, up to this many (an invitation). */
  most: number;
  action: string;
  onPick: (chosen: Person[]) => void;
};

/** The friends with their photos, to choose one or a few, and the button that goes on. */
export function friendPicker({ friends, most, action, onPick }: PickerOptions): HTMLElement {
  if (friends.length === 0)
    return h('p', { className: 'muted' }, 'Você ainda não tem amigos para escolher.');
  const several = most > 1;
  const button = h(
    'button',
    { className: 'button', attrs: { type: 'submit', disabled: '' } },
    action,
  );
  const form = h(
    'form',
    {
      className: 'picker',
      on: {
        change: () => {
          const count = chosen().length;
          button.disabled = count === 0 || count > most;
        },
        submit: (event) => {
          event.preventDefault();
          const picked = chosen();
          if (picked.length > 0 && picked.length <= most) onPick(picked);
        },
      },
    },
    h(
      'ul',
      { className: 'picker-list' },
      ...friends.map((friend) =>
        h(
          'li',
          {},
          h(
            'label',
            {},
            h('input', {
              attrs: { type: several ? 'checkbox' : 'radio', name: 'friend', value: friend.userId },
            }),
            photoOf(friend, 30),
            h('span', {}, friend.name),
          ),
        ),
      ),
    ),
    several && h('p', { className: 'muted' }, `Até ${most} amigos.`),
    h('div', { className: 'actions' }, button),
  );

  function chosen(): Person[] {
    const ids = new Set(new FormData(form).getAll('friend'));
    return friends.filter((friend) => ids.has(friend.userId));
  }
  return form;
}
