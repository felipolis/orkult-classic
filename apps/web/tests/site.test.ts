import { expect, test } from '@playwright/test';
import { SITE_WITHOUT_ACCOUNTS } from '../playwright.config.ts';

test.use({ locale: 'pt-BR' });

test('the first page is the sign-in form of 2008, ready to type in', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('orkult - login');
  await expect(page.getByRole('img', { name: 'orkult' }).first()).toBeVisible();
  await expect(page.getByLabel('E-mail:')).toBeFocused();
  await expect(page.getByLabel('Senha:')).toHaveAttribute('type', 'password');
  await expect(page.getByRole('checkbox', { name: 'Salvar as minhas informações' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ENTRE JÁ' })).toBeVisible();
});

test('"Sobre o orkult" opens in the castro layout and leads back to the start', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Sobre o orkult' }).click();

  await expect(page).toHaveTitle('orkult - Sobre');
  await expect(page.getByRole('heading', { name: 'orkult' })).toBeVisible();

  await page.getByRole('link', { name: 'Início' }).click();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
});

test('a page that does not exist says so', async ({ page }) => {
  const response = await page.goto('/no-such-page');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
});

test('the language changes from the footer, on any page, and stays changed', async ({ page }) => {
  await page.goto('/no-such-page');
  await page.getByRole('button', { name: 'orkult in English' }).click();
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'JOIN NOW' })).toBeVisible();

  await page.getByRole('button', { name: 'orkult em português' }).click();
  await expect(page.getByRole('link', { name: 'ENTRE JÁ' })).toBeVisible();
});

test.describe('in a browser set to English', () => {
  test.use({ locale: 'en-US' });

  test('the site starts in English', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });
});

test('a made-up language is ignored', async ({ request }) => {
  const answer = await request.get('/', { headers: { cookie: 'language=../../etc' } });

  expect(answer.status()).toBe(200);
  expect(await answer.text()).toContain('lang="pt-BR"');
});

test('while nobody can sign in, the form never puts the password in the address', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('E-mail:').fill('ana@example.com');
  await page.getByLabel('Senha:').fill('a-secret');
  await page.getByRole('button', { name: 'Login' }).click();

  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  expect(page.url()).not.toContain('a-secret');
});

test('no other site can put Orkult in a frame', async ({ request }) => {
  const headers = (await request.get('/')).headers();

  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers).not.toHaveProperty('x-powered-by');
});

test('50 people at once get an answer from the database', async ({ request }) => {
  const answers = await Promise.all(Array.from({ length: 50 }, () => request.get('/api/health')));

  expect(answers.map((answer) => answer.status())).toEqual(Array(50).fill(200));
  expect(await answers[0]?.json()).toEqual({ status: 'ok' });
});

test('with Contas out of reach, the site says so and keeps serving pages', async ({ request }) => {
  const health = await request.get(`${SITE_WITHOUT_ACCOUNTS}/api/health`);

  expect(health.status()).toBe(503);
  expect(await health.json()).toEqual({ status: 'unavailable' });
  expect((await request.get(SITE_WITHOUT_ACCOUNTS)).status()).toBe(200);
});
