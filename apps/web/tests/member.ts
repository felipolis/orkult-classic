import { type Browser, expect, type Page } from '@playwright/test';
import { forgetEmailsAskedFor } from './email-count.ts';
import { linkReceivedBy, newAddress } from './mailbox.ts';

export const PASSWORD = 'pão de queijo';

export type Member = { email: string; uid: string; firstName: string };

/** The day and month of a birthday; any member not given one was born on the 9th of March. */
export type Birthday = { day: number; month: number };

export async function signUp(page: Page, email: string, password = PASSWORD): Promise<void> {
  await forgetEmailsAskedFor();
  await page.goto('/join');
  await page.getByLabel('E-mail:').fill(email);
  await page.getByLabel('Senha:', { exact: true }).fill(password);
  await page.getByLabel('Repita a senha:').fill(password);
  await page.getByRole('button', { name: 'criar conta' }).click();
  await expect(page.getByRole('status')).toContainText(email);
}

/** Leaves the page signed in as someone new, who already made a profile. */
export async function newMember(
  page: Page,
  firstName = 'Ana',
  born: Birthday = { day: 9, month: 3 },
): Promise<Member> {
  const email = newAddress();
  await signUp(page, email);
  await page.goto(await linkReceivedBy(email, 'confirme'));
  await page.getByLabel('Senha:').fill(PASSWORD);
  await page.getByRole('button', { name: 'confirmar' }).click();

  // Nobody goes further without a profile.
  await expect(page).toHaveURL('/profile/create');
  await page.getByLabel('nome:', { exact: true }).fill(firstName);
  await page.getByLabel('sobrenome:', { exact: true }).fill('Example');
  await page.getByLabel('sexo:', { exact: true }).selectOption({ label: 'feminino' });
  await page.getByLabel('data de nascimento:', { exact: true }).selectOption(String(born.day));
  await page.getByLabel('mês', { exact: true }).selectOption(String(born.month));
  await page.getByLabel('ano de nascimento:', { exact: true }).fill('1988');
  await page.getByLabel('país:', { exact: true }).selectOption({ label: 'Brasil' });
  await page.getByLabel('Li e aceito').check();
  await page.getByRole('button', { name: 'criar perfil' }).click();
  await expect(page).toHaveURL('/home');

  // The photo and the name both lead to the profile.
  const link = page.getByRole('link', { name: `${firstName} Example` }).first();
  const uid = new URL((await link.getAttribute('href')) ?? '', 'http://x').searchParams.get('uid');
  return { email, uid: uid ?? '', firstName };
}

export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  if (new URL(page.url(), 'http://localhost').pathname !== '/') await page.goto('/');
  await page.getByLabel('E-mail:').fill(email);
  await page.getByLabel('Senha:').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
}

/** Someone else, in a browser of their own, signed in and with a profile. */
export async function secondPerson(
  browser: Browser,
  firstName: string,
  born?: Birthday,
): Promise<Member & { page: Page }> {
  const page = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  return { ...(await newMember(page, firstName, born)), page };
}

/** The first asks, from their page, and the second says yes on the home page. */
export async function befriend(
  asking: Page,
  answering: Page,
  answeringUid: string,
  askingName: string,
) {
  await asking.goto(`/friends/add?uid=${answeringUid}`);
  await asking.getByRole('button', { name: 'enviar' }).click();
  await expect(asking).toHaveURL(`/profile?uid=${answeringUid}`);
  await answering.goto('/home');
  await answering
    .getByRole('form', { name: `${askingName} Example` })
    .getByRole('button', { name: 'sim' })
    .click();
  await expect(answering.getByText('novos pedidos de amizade')).toBeHidden();
}

/** A first name no other run has, made of letters only, to find what is about this one person. */
export function uniqueName(start: string): string {
  const letters = Date.now()
    .toString(26)
    .replace(/\d/g, (digit) => String.fromCharCode(97 + Number(digit)))
    .slice(-6);
  return `${start}${letters}`;
}
