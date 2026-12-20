'use server';

import { EmailKind } from '@orkult/contracts/notifications';
import { redirect } from 'next/navigation';
import { read, readAll } from '../forms/read.ts';
import { requirePerson } from '../people/person.ts';
import { notifications } from '../server/notifications.ts';
import { settingsLink } from '../updates/links.ts';

// Who acts is always whoever is signed in, never someone the form names.

/** "privacidade": whether friends get one's updates, and whether the home shows theirs. */
export async function saveUpdateSettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await notifications().saveUpdateSettings({
    userId: account.userId,
    hideMyUpdates: read(form, 'mine') === 'hide',
    hideFriendsUpdates: read(form, 'friends') === 'hide',
  });
  redirect(`${settingsLink('privacy')}&saved`);
}

/** "notificações": a box for each kind of e-mail; the ones not checked are not wanted. */
export async function saveEmailSettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const checked = new Set(readAll(form, 'email'));
  const emails = Object.values(EmailKind)
    .filter((kind): kind is EmailKind => typeof kind === 'number' && kind > 0)
    .map((kind) => ({ kind, wanted: checked.has(String(kind)) }));
  await notifications().saveEmailSettings({ userId: account.userId, emails });
  redirect(`${settingsLink('notifications')}&saved`);
}
