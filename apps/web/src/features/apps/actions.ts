'use server';

import { MAX_REVIEW_COMMENT } from '@orkult/contracts/app-rules';
import { AddDenial, RateDenial } from '@orkult/contracts/apps';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { apps } from '@/server/apps.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { appInfoLink, canvasLink, myAppsLink } from './links.ts';

// Whoever adds, removes, arranges or rates is always whoever is signed in, never someone the form
// names. An id Apps cannot read is treated as an app that does not exist.

/** Where a form came from, so it goes back there; anything else goes to "meus aplicativos". */
const BACK = {
  mine: () => myAppsLink,
  info: appInfoLink,
  profile: () => '/profile',
} as const;

function backOf(form: FormData, appId: string, note: string): string {
  const where = read(form, 'back');
  const to = (Object.hasOwn(BACK, where) ? BACK[where as keyof typeof BACK] : BACK.mine)(appId);
  return `${to}${to.includes('?') ? '&' : '?'}note=${note}`;
}

/** "adicionar aplicativo", with the two boxes that come checked; then the app opens. */
export async function addApp(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const appId = read(form, 'id');
  const { denial } = await unlessInvalid(
    apps().addApp({
      userId: account.userId,
      appId,
      onProfile: form.has('onProfile'),
      postsUpdates: form.has('postsUpdates'),
    }),
    { denial: AddDenial.ADD_DENIAL_NO_SUCH_APP },
  );
  if (denial === AddDenial.ADD_DENIAL_TOO_MANY) redirect(`${appInfoLink(appId)}&note=tooMany`);
  if (denial !== undefined) redirect('/apps');
  redirect(canvasLink(appId));
}

/** "remover": the app, its data and one's rating go; others' boxes are not touched. */
export async function removeApp(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const appId = read(form, 'id');
  await unlessInvalid(apps().removeApp({ userId: account.userId, appId }), {});
  redirect(backOf(form, appId, 'removed'));
}

/** Whether the app shows on the profile and posts to friends' updates. */
export async function setAppSettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const appId = read(form, 'id');
  await unlessInvalid(
    apps().setAppSettings({
      userId: account.userId,
      appId,
      onProfile: form.has('onProfile'),
      postsUpdates: form.has('postsUpdates'),
    }),
    {},
  );
  redirect(backOf(form, appId, 'saved'));
}

/** The arrows of "meus aplicativos": one app a place up or down; the first three open first. */
export async function moveApp(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const userId = account.userId;
  const appId = read(form, 'id');
  const step = read(form, 'to') === 'up' ? -1 : 1;
  const { apps: added } = await apps().listAdded({ ownerId: userId, viewerId: userId });
  const order = added.flatMap(({ card }) => (card ? [card.appId] : []));
  const from = order.indexOf(appId);
  const to = from + step;
  if (from >= 0 && to >= 0 && to < order.length) {
    [order[from], order[to]] = [order[to] as string, appId];
    // Apps takes only the whole list; one changed meanwhile elsewhere is simply not arranged.
    await unlessInvalid(apps().arrangeApps({ userId, appIds: order }), {});
  }
  redirect(myAppsLink);
}

/** One's stars and comment for an app one has added; rating again replaces them. */
export async function rateApp(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const appId = read(form, 'id');
  const stars = Math.trunc(Number(read(form, 'stars')));
  const comment = read(form, 'comment').trim().slice(0, MAX_REVIEW_COMMENT);
  if (!(stars >= 1 && stars <= 5)) redirect(`${appInfoLink(appId)}&note=noStars`);
  const { denial } = await unlessInvalid(
    apps().rateApp({ userId: account.userId, appId, stars, comment }),
    { denial: RateDenial.RATE_DENIAL_NO_SUCH_APP },
  );
  redirect(`${appInfoLink(appId)}&note=${denial === undefined ? 'rated' : 'notRated'}`);
}
