import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { SITE_WITHOUT_ACCOUNTS } from '../playwright.config.ts';
import { linkReceivedBy, newAddress, receivedBy } from './mailbox.ts';

const PASSWORD = 'pão de queijo';

test.use({ locale: 'pt-BR' });

test('someone signs up, confirms by e-mail, comes in and leaves', async ({ page, context }) => {
  const email = await newMember(page);

  await expect(page.getByRole('navigation').getByText(email)).toBeVisible();
  const [session] = await sessionOf(context);
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax', expires: -1 });

  // Who is already in does not see the login page again.
  await page.goto('/');
  await expect(page).toHaveURL('/home');

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
  expect(await sessionOf(context)).toEqual([]);

  // A copy of the old cookie is worth nothing: the session ended in Contas too.
  if (session) await context.addCookies([session]);
  await page.goto('/home');
  await expect(page).toHaveURL('/');
});

test('a link asked for by a stranger is no use to them nor to the owner', async ({ page }) => {
  const email = newAddress();
  await signUp(page, email, 'from a stranger');
  await page.goto(await linkReceivedBy(email, 'confirme'));
  await page.getByLabel('Senha:').fill(PASSWORD);
  await page.getByRole('button', { name: 'confirmar' }).click();

  await expect(page.getByText('Esta não é a senha deste pedido.')).toBeVisible();
});

test('an e-mail without its end is a wrong one, not a broken site', async ({ page }) => {
  await page.goto('/');
  await logIn(page, 'ana@gmail');

  await expect(page.getByText('O e-mail e a senha não coincidem.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login' })).toBeFocused();
});

test('clicking twice sends the form once', async ({ page }) => {
  const email = newAddress();
  await page.goto('/recover-password');
  await page.getByLabel('E-mail:').fill(email);
  await page.getByRole('button', { name: 'enviar' }).dblclick();
  await expect(page.getByRole('status')).toContainText(email);

  expect(await receivedBy(email, 1)).toHaveLength(1);
});

test('a wrong password keeps what was typed, except the password', async ({ page, context }) => {
  await page.goto('/');
  await page.getByLabel('E-mail:').fill('ana@example.com');
  await page.getByLabel('Senha:').fill('a-secret');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Login' }).click();

  await expect(page.getByText('O e-mail e a senha não coincidem.')).toBeVisible();
  await expect(page.getByLabel('E-mail:')).toHaveValue('ana@example.com');
  await expect(page.getByRole('checkbox')).toBeChecked();
  await expect(page.getByLabel('Senha:')).toHaveValue('');
  expect(page.url()).not.toContain('a-secret');
  expect(await sessionOf(context)).toEqual([]);
});

test('"remember" keeps the session after the browser closes', async ({ page, context }) => {
  const email = await newMember(page);
  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByRole('checkbox').check();
  await logIn(page, email);
  await expect(page).toHaveURL('/home');

  const [session] = await sessionOf(context);
  const days = ((session?.expires ?? 0) - Date.now() / 1000) / 86_400;
  expect(Math.round(days)).toBe(30);
});

test('a new password closes the sessions that were open', async ({ page, browser }) => {
  const email = await newMember(page);
  const other = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  await logIn(other, email);
  await expect(other).toHaveURL('/home');

  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByRole('link', { name: 'Não consigo acessar minha conta' }).click();
  await page.getByLabel('E-mail:').fill(email);
  await page.getByRole('button', { name: 'enviar' }).click();
  await expect(page.getByRole('status')).toContainText(email);

  const link = await linkReceivedBy(email, 'nova senha');
  await page.goto(link);
  await chooseNewPassword(page, 'outra senha boa');
  await expect(page.getByRole('status')).toContainText('sua senha foi trocada');

  await other.goto('/home');
  await expect(other).toHaveURL('/');
  await logIn(other, email, 'outra senha boa');
  await expect(other).toHaveURL('/home');
  await other.context().close();

  await page.goto(link);
  await chooseNewPassword(page, 'mais uma senha');
  await expect(page.getByText('Este link não vale mais.')).toBeVisible();
});

test('the language goes with the account: to the e-mails and to other computers', async ({
  page,
  browser,
}) => {
  const email = await newMember(page);
  await page.getByRole('button', { name: 'orkult in English' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to orkult' })).toBeVisible();

  const other = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  await other.goto('/recover-password');
  await other.getByLabel('E-mail:').fill(email);
  await other.getByRole('button', { name: 'enviar' }).click();
  expect(await linkReceivedBy(email, 'choose a new password')).toContain('/new-password?t=');

  await logIn(other, email);
  await expect(other.getByRole('heading', { name: 'Welcome to orkult' })).toBeVisible();
  await other.context().close();
});

test('the forms say what is wrong before anything is sent', async ({ page }) => {
  const email = newAddress();
  await page.goto('/join');
  await page.getByLabel('E-mail:').fill(email);
  await page.getByLabel('Senha:', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Repita a senha:').fill('something else');
  await page.getByRole('button', { name: 'criar conta' }).click();

  await expect(page.getByText('As duas senhas não são iguais.')).toBeVisible();
  await expect(page.getByLabel('E-mail:')).toHaveValue(email);
});

test('a form that skips the checks of the browser is checked again', async ({ page }) => {
  await page.goto('/join');
  await page.locator('form', { has: page.locator('#email') }).evaluate((form) => {
    form.setAttribute('novalidate', '');
  });
  await page.getByLabel('E-mail:').fill('not an e-mail');
  await page.getByRole('button', { name: 'criar conta' }).click();

  await expect(page.getByText('Confira o que você digitou')).toBeVisible();
});

test('a made-up link opens nothing', async ({ page }) => {
  await page.goto('/verify?t=made-up');
  await page.getByLabel('Senha:').fill(PASSWORD);
  await page.getByRole('button', { name: 'confirmar' }).click();

  await expect(page.getByText('Este link não vale mais.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Criar a conta de novo' })).toBeVisible();
});

test('with Contas out of reach, the login says sorry as in 2008', async ({ page }) => {
  await page.goto(SITE_WITHOUT_ACCOUNTS);
  await page.getByLabel('E-mail:').fill('ana@example.com');
  await page.getByLabel('Senha:').fill(PASSWORD);
  await page.getByRole('button', { name: 'Login' }).click();

  await expect(page.getByRole('heading', { name: 'Bad, bad server' })).toBeVisible();
});

test.describe('in a browser without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the forms still work', async ({ page }) => {
    const email = await newMember(page);
    await page.getByRole('button', { name: 'Sair' }).click();
    await logIn(page, email);
    await expect(page).toHaveURL('/home');
  });
});

async function signUp(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/join');
  await page.getByLabel('E-mail:').fill(email);
  await page.getByLabel('Senha:', { exact: true }).fill(password);
  await page.getByLabel('Repita a senha:').fill(password);
  await page.getByRole('button', { name: 'criar conta' }).click();
  await expect(page.getByRole('status')).toContainText(email);
}

/** Leaves the page signed in as someone new. */
async function newMember(page: Page): Promise<string> {
  const email = newAddress();
  await signUp(page, email);
  await page.goto(await linkReceivedBy(email, 'confirme'));
  await page.getByLabel('Senha:').fill(PASSWORD);
  await page.getByRole('button', { name: 'confirmar' }).click();
  await expect(page).toHaveURL('/home');
  return email;
}

async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  if (new URL(page.url(), 'http://localhost').pathname !== '/') await page.goto('/');
  await page.getByLabel('E-mail:').fill(email);
  await page.getByLabel('Senha:').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
}

async function chooseNewPassword(page: Page, password: string): Promise<void> {
  await page.getByLabel('Senha:', { exact: true }).fill(password);
  await page.getByLabel('Repita a senha:').fill(password);
  await page.getByRole('button', { name: 'trocar senha' }).click();
}

async function sessionOf(context: BrowserContext) {
  return (await context.cookies()).filter(({ name }) => name === 'session');
}
