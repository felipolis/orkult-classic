'use server';

import { status } from '@grpc/grpc-js';
import { ConfirmSignUpDenial, LogInDenial, type OpenedSession } from '@orkult/contracts/accounts';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { read } from '../forms/read.ts';
import { keepLanguage } from '../i18n/language-cookie.ts';
import { accounts } from '../server/accounts.ts';
import { clientAddress } from '../server/client-address.ts';
import { endSession, keepSession } from './session.ts';

type FormError =
  | 'wrongEmailOrPassword'
  | 'wrongSignUpPassword'
  | 'tooManyAttempts'
  | 'tooManyEmails'
  | 'invalidEmail'
  | 'invalidPassword'
  | 'invalidEmailOrPassword'
  | 'differentPasswords'
  | 'alreadyMember'
  | 'oldLink'
  | 'suspended'
  | 'removed';

/** What a form shows after it is sent: what went wrong, or that it worked. */
export type FormState = {
  error?: FormError;
  done?: boolean;
  email?: string;
  remember?: boolean;
  /** With "suspended": until when, in milliseconds since 1970. */
  until?: number;
};

// Anyone can call these with anything, so every field is read as text and Contas checks it.

export async function logIn(_: FormState, form: FormData): Promise<FormState> {
  const email = read(form, 'email');
  const remember = form.has('remember');
  const attempt = {
    email,
    password: read(form, 'password'),
    remember,
    clientAddress: await clientAddress(),
  };
  // What cannot be an e-mail or a password is as wrong as any other.
  return orError('wrongEmailOrPassword', { email, remember }, async () => {
    const { outcome, suspendedUntil } = await accounts().logIn(attempt);
    if (outcome?.$case === 'session') return comeIn(outcome.value, remember);
    switch (outcome?.value) {
      case LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS:
        return { error: 'tooManyAttempts' };
      // Told only to whoever typed the right password.
      case LogInDenial.LOG_IN_DENIAL_SUSPENDED:
        return { error: 'suspended', until: suspendedUntil?.getTime() };
      case LogInDenial.LOG_IN_DENIAL_REMOVED:
        return { error: 'removed' };
      default:
        return { error: 'wrongEmailOrPassword' };
    }
  });
}

export async function logOut(): Promise<void> {
  await endSession();
  redirect('/');
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const email = read(form, 'email');
  const password = newPassword(form);
  if (password === undefined) return { error: 'differentPasswords', email };

  const request = {
    email,
    password,
    language: await getLocale(),
    clientAddress: await clientAddress(),
  };
  return orError('invalidEmailOrPassword', { email }, async () => {
    await accounts().signUp(request);
    return { done: true };
  });
}

export async function confirmSignUp(_: FormState, form: FormData): Promise<FormState> {
  const request = {
    token: read(form, 'token'),
    password: read(form, 'password'),
    clientAddress: await clientAddress(),
  };
  return orError('wrongSignUpPassword', {}, async () => {
    const { outcome } = await accounts().confirmSignUp(request);
    if (outcome?.$case === 'session') return comeIn(outcome.value, false);
    switch (outcome?.value) {
      case ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_WRONG_PASSWORD:
        return { error: 'wrongSignUpPassword' };
      case ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_TOO_MANY_ATTEMPTS:
        return { error: 'tooManyAttempts' };
      case ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_ALREADY_MEMBER:
        return { error: 'alreadyMember' };
      default:
        return { error: 'oldLink' };
    }
  });
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = read(form, 'email');
  const request = { email, language: await getLocale(), clientAddress: await clientAddress() };
  return orError('invalidEmail', { email }, async () => {
    await accounts().requestPasswordReset(request);
    return { done: true };
  });
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const password = newPassword(form);
  if (password === undefined) return { error: 'differentPasswords' };

  const request = { token: read(form, 'token'), password, clientAddress: await clientAddress() };
  return orError('invalidPassword', {}, async () => {
    const { changed } = await accounts().resetPassword(request);
    return changed ? { done: true } : { error: 'oldLink' };
  });
}

/** The password typed twice, or nothing when the two are not the same. */
function newPassword(form: FormData): string | undefined {
  const password = read(form, 'password');
  return password === read(form, 'repeated') ? password : undefined;
}

async function comeIn(session: OpenedSession, remember: boolean): Promise<never> {
  await keepSession(session, remember);
  await keepLanguage(session.language);
  redirect('/home');
}

/** Sends the form and gives back what was typed. Contas refuses what breaks the rules. */
async function orError(
  invalid: FormError,
  typed: Pick<FormState, 'email' | 'remember'>,
  send: () => Promise<FormState>,
): Promise<FormState> {
  try {
    return { ...typed, ...(await send()) };
  } catch (error) {
    switch ((error as { code?: unknown }).code) {
      case status.INVALID_ARGUMENT:
        return { ...typed, error: invalid };
      case status.RESOURCE_EXHAUSTED:
        return { ...typed, error: 'tooManyEmails' };
      default:
        throw error;
    }
  }
}
