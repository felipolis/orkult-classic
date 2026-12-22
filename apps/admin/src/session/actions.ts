'use server';

import { LogInDenial, TakeAccessDenial } from '@orkult/contracts/staff';
import { MIN_STAFF_PASSWORD_LENGTH } from '@orkult/contracts/staff-rules';
import { redirect } from 'next/navigation';
import { loginLink, queueLink } from '../panel/links.ts';
import { clientAddress } from '../server/client-address.ts';
import { staffService } from '../server/services.ts';
import { unlessRefused } from '../server/unless-refused.ts';
import { endSession, keepSession } from './session.ts';

export type LoginState = { error?: string; email?: string };

const WRONG = 'E-mail, senha ou código errado. Confira os três e espere um código novo.';

export async function logIn(_: LoginState, form: FormData): Promise<LoginState> {
  const email = read(form, 'email');
  const answer = await unlessRefused(
    staffService().logIn({
      email,
      password: read(form, 'password'),
      code: read(form, 'code'),
      clientAddress: await clientAddress(),
    }),
  );
  const outcome = answer?.outcome;
  if (outcome?.$case === 'session') {
    await keepSession(outcome.value);
    redirect(queueLink('abertos'));
  }
  const tooMany = outcome?.value === LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS;
  return {
    email,
    error: tooMany ? 'Tentativas demais. Espere um pouco antes de tentar de novo.' : WRONG,
  };
}

export async function logOut(): Promise<void> {
  await endSession();
  redirect(loginLink());
}

export type AccessState = { error?: string; name?: string; gone?: boolean };

/** Chooses the password and connects the phone, then comes in. */
export async function takeAccess(_: AccessState, form: FormData): Promise<AccessState> {
  const name = read(form, 'name').trim();
  const password = read(form, 'password');
  if (!name) return { name, error: 'Escreva o seu nome.' };
  if (password.length < MIN_STAFF_PASSWORD_LENGTH) {
    return {
      name,
      error: `A senha precisa de pelo menos ${MIN_STAFF_PASSWORD_LENGTH} caracteres.`,
    };
  }
  if (password !== read(form, 'repeat')) return { name, error: 'As duas senhas são diferentes.' };
  const answer = await unlessRefused(
    staffService().takeAccess({
      token: read(form, 'token'),
      name,
      password,
      code: read(form, 'code'),
      clientAddress: await clientAddress(),
    }),
  );
  const outcome = answer?.outcome;
  if (outcome?.$case === 'session') {
    await keepSession(outcome.value);
    redirect(queueLink('abertos'));
  }
  switch (outcome?.value) {
    case TakeAccessDenial.TAKE_ACCESS_DENIAL_LINK_GONE:
      return { gone: true };
    case TakeAccessDenial.TAKE_ACCESS_DENIAL_WRONG_CODE:
      return { name, error: 'O código não confere. Digite o que o aplicativo mostra agora.' };
    case TakeAccessDenial.TAKE_ACCESS_DENIAL_EASY_PASSWORD:
      return {
        name,
        error:
          'Esta senha é fácil de adivinhar: tem palavras comuns, sequências, o seu nome ou o seu e-mail. Tente algumas palavras sem relação entre si.',
      };
    default:
      return { name, error: 'Confira o nome, a senha e o código.' };
  }
}

/** Anyone can call these with anything: every field is read as text, and Equipe checks it. */
function read(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === 'string' ? value : '';
}
