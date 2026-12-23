'use server';

import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { friends } from '@/server/friends.ts';
import { spamLink } from './links.ts';

/** "denunciar spam" on a friend request: to the folder "spam", and to the staff. */
export async function reportRequest(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const { reported } = await unlessInvalid(
    friends().reportRequest({ userId: account.userId, fromUserId: read(form, 'uid') }),
    { reported: false },
  );
  redirect(reported ? spamLink('requests', { reported: '1' }) : '/home');
}

/** "excluir" in the folder "spam": gone for good. */
export async function deleteReportedRequests(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const fromUserIds = readAll(form, 'uid');
  if (fromUserIds.length > 0) {
    await unlessInvalid(
      friends().deleteReportedRequests({ userId: account.userId, fromUserIds }),
      undefined,
    );
  }
  redirect(spamLink('requests'));
}
