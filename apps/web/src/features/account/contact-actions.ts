'use server';

import { status } from '@grpc/grpc-js';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { contactEmailLink } from '@/features/profile/links.ts';
import { read } from '@/lib/read-form.ts';
import { accounts } from '@/server/accounts.ts';
import { clientAddress } from '@/server/client-address.ts';
import type { FormState } from './actions.ts';

/**
 * "atualizar" on the main e-mail, "verificar este e-mail" and giving the change up: a link goes to
 * the address, unless it is one already proven.
 */
export async function changeContactEmail(_: FormState, form: FormData): Promise<FormState> {
  const { account } = await requirePerson();
  const email = read(form, 'email');
  try {
    await accounts().requestContactEmail({
      userId: account.userId,
      email,
      clientAddress: await clientAddress(),
    });
  } catch (error) {
    switch ((error as { code?: unknown }).code) {
      case status.INVALID_ARGUMENT:
        return { email, error: 'invalidEmail' };
      case status.RESOURCE_EXHAUSTED:
        return { email, error: 'tooManyEmails' };
      default:
        throw error;
    }
  }
  if (read(form, 'back') === 'here') return { done: true };
  redirect(contactEmailLink());
}

/** The button of the page the link opens: opening it alone changes nothing, as robots open links. */
export async function confirmContactEmail(_: FormState, form: FormData): Promise<FormState> {
  const { account } = await requirePerson();
  const { changed } = await accounts().confirmContactEmail({
    userId: account.userId,
    token: read(form, 'token'),
  });
  return changed ? { done: true } : { error: 'oldLink' };
}
