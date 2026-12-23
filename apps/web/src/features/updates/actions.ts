'use server';

import { revalidatePath } from 'next/cache';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { notifications } from '@/server/notifications.ts';

// Who acts is always whoever is signed in, never someone the form names.

/** "ocultar" on "minhas atualizações": friends stop seeing that one. */
export async function hideUpdate(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const request = { ownerId: account.userId, updateId: read(form, 'id') };
  await unlessInvalid(notifications().hideUpdate(request), undefined);
  revalidatePath('/updates/mine');
}

/** The group picked over the box of updates on the home; empty for all friends. */
export async function chooseUpdatesGroup(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const groupId = read(form, 'group');
  const request = { userId: account.userId, ...(groupId ? { groupId } : {}) };
  await unlessInvalid(notifications().chooseUpdatesGroup(request), undefined);
  revalidatePath('/home');
  revalidatePath('/updates');
}
