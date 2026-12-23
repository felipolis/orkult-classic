import { MAX_APPS } from './app-rules.js';

/**
 * The boxes under a profile, which their owner drags into the order they like (June 2008): the
 * photos, the videos, the testimonials and each app. Perfil keeps the order as a list of these.
 */
const OWN_BOXES = ['photos', 'videos', 'testimonials'] as const;
export const MAX_BOXES = OWN_BOXES.length + MAX_APPS;

const BOX = new RegExp(`^(${OWN_BOXES.join('|')}|app-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$`);

export function appBox(appId: string): string {
  return `app-${appId}`;
}

export function isBox(name: string): boolean {
  return BOX.test(name);
}

/** The same list with these, in their order, where others of their kind stood. */
export function intoPlaces<Item>(list: Item[], isOne: (item: Item) => boolean, these: Item[]) {
  const waiting = [...these];
  return list.map((item) => (isOne(item) ? (waiting.shift() ?? item) : item));
}

/** The boxes as their owner left them; one never moved comes after those, in the usual order. */
export function inOrder<Box extends { name: string }>(boxes: Box[], saved: string[]): Box[] {
  const place = (box: Box) => {
    const index = saved.indexOf(box.name);
    return index === -1 ? saved.length : index;
  };
  return boxes.toSorted((a, b) => place(a) - place(b));
}
