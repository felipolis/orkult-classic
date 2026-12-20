import { notifications, profiles } from './services.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Friends of Alice who change their status now and then: a status line a day of the week, so
 * her home always has updates of the last 24 hours. The rest of the updates come by themselves,
 * from the albums, videos, testimonials and tabs above, when Notificações is running.
 */
const weekStatuses: { key: string; lines: string[] }[] = [
  {
    key: 'ben',
    lines: [
      'Sunday football [:D]',
      'Back to the books [:(]',
      '[b]Two[/b] exams to go',
      'Coffee number four...',
      '[orange]Last exam![/orange]',
      'Free at last [8)]',
      'Pizza with the guys',
    ],
  },
  {
    key: 'grace',
    lines: [
      'Book club tonight',
      'Baking again [:)]',
      '[pink]Happy[/pink] Tuesday',
      'Rainy day, good book',
      'Yoga at 7',
      'Movie night [;)]',
      'Long walk in the park',
    ],
  },
  {
    key: 'felix',
    lines: [
      'Bom dia from Lisbon',
      'Pastéis de nata [:D]',
      'Tram 28, as always',
      '[blue]Surf[/blue] at Cascais',
      'Fado tonight',
      'Missing the sun [:(]',
      'Sardines on the grill',
    ],
  },
];

/** Sets the line of the day for whoever had no update in the last 24 hours. */
export async function addFreshUpdates(id: (key: string) => string): Promise<void> {
  const today = new Date().getDay();
  for (const { key, lines } of weekStatuses) {
    const { updates } = await notifications.listMyUpdates({ ownerId: id(key) });
    const newest = updates[0]?.at ?? 0;
    if (Date.now() - newest < DAY_MS) continue;
    const { outcome } = await profiles.setStatus({ userId: id(key), text: lines[today] ?? '' });
    if (outcome?.$case !== 'kept') throw new Error(`${key} could not set a status`);
  }
}
