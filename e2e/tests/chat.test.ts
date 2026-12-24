import { expect, type Page, test } from '@playwright/test';
import { befriend, logIn, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

/** The chat bar, at the foot of every page of someone signed in. */
const chatBar = (page: Page, count: number) =>
  page.getByRole('button', { name: `bate-papo (${count})` });
const chatWith = (page: Page, name: string) =>
  page.getByRole('region', { name: `bate-papo com ${name}` });

test('two friends see each other on line and chat live, in windows that stay open', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  await page.goto('/home');
  await bia.page.goto('/home');
  await expect(chatBar(page, 1)).toBeVisible();
  await expect(chatBar(bia.page, 1)).toBeVisible();

  // Ana opens the list and picks Bia, who shows as available.
  await chatBar(page, 1).click();
  await page.getByRole('button', { name: 'Bia Example, disponível' }).click();
  const anaWindow = chatWith(page, 'Bia Example');
  await anaWindow.getByRole('textbox').fill('oi Bia :) <b>tudo bem?</b>');
  await anaWindow.getByRole('textbox').press('Enter');
  await expect(anaWindow.getByText('<b>tudo bem?</b>')).toBeVisible();

  // On Bia's page, nothing reloads: the window opens by itself with the line and its smiley.
  const biaWindow = chatWith(bia.page, 'Ana Example');
  await expect(biaWindow.getByText('<b>tudo bem?</b>')).toBeVisible();
  await expect(biaWindow.locator('b', { hasText: 'Ana:' })).toBeVisible();
  await expect(biaWindow.getByRole('img', { name: ':)' })).toBeVisible();
  await biaWindow.getByRole('textbox').fill('tudo ótimo!');
  await biaWindow.getByRole('textbox').press('Enter');
  await expect(anaWindow.getByText('tudo ótimo!')).toBeVisible();

  // Another page, and a reload: the window is still there, with the conversation.
  await page.goto('/scraps');
  await expect(chatWith(page, 'Bia Example').getByText('tudo ótimo!')).toBeVisible();
  await page.reload();
  await expect(chatWith(page, 'Bia Example').getByText('tudo ótimo!')).toBeVisible();

  // Minimized, only the title stays; closed, it goes.
  await chatWith(page, 'Bia Example').getByRole('button', { name: 'minimizar' }).click();
  await expect(chatWith(page, 'Bia Example').getByRole('textbox')).toBeHidden();
  await chatWith(page, 'Bia Example').getByRole('button', { name: 'fechar' }).click();
  await expect(chatWith(page, 'Bia Example')).toBeHidden();

  // "chat" on Bia's profile opens it again.
  await page.goto(`/profile?uid=${bia.uid}`);
  await page.getByRole('button', { name: 'chat', exact: true }).click();
  await expect(chatWith(page, 'Bia Example').getByText('tudo ótimo!')).toBeVisible();
});

test('busy shows red, off-line hides; a line to someone away waits for their return', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  await page.goto('/home');
  await bia.page.goto('/home');
  await chatBar(page, 1).click();
  await expect(page.getByRole('button', { name: 'Bia Example, disponível' })).toBeVisible();

  // Bia chooses under her name; Ana's list follows without a reload.
  await bia.page.getByRole('button', { name: 'disponível' }).first().click();
  await bia.page.getByRole('button', { name: 'ocupado' }).click();
  await expect(page.getByRole('button', { name: 'Bia Example, ocupado' })).toBeVisible();
  await bia.page.getByRole('button', { name: 'ocupado' }).first().click();
  await bia.page.getByRole('button', { name: 'off-line' }).click();
  await expect(chatBar(page, 0)).toBeVisible();
  await expect(page.getByText('Nenhum amigo on-line agora.')).toBeVisible();
  // Hidden, Bia still sees Ana.
  await expect(chatBar(bia.page, 1)).toBeVisible();

  // Back to available, Ana opens a window; then Bia closes her browser and Ana writes.
  await bia.page.getByRole('button', { name: 'off-line' }).first().click();
  await bia.page.getByRole('button', { name: 'disponível' }).click();
  await expect(chatBar(page, 1)).toBeVisible();
  await page.getByRole('button', { name: 'Bia Example, disponível' }).click();
  await bia.page.context().close();
  const window = chatWith(page, 'Bia Example');
  await window.getByRole('textbox').fill('me liga quando voltar');
  await window.getByRole('textbox').press('Enter');
  await expect(window.getByText('me liga quando voltar')).toBeVisible();

  // Bia comes back in a new browser: the window opens with what she missed.
  const back = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  await logIn(back, bia.email);
  await expect(chatWith(back, 'Ana Example').getByText('me liga quando voltar')).toBeVisible();
});

test('the chat list, in the settings, decides who sees the person', async ({ page, browser }) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  await page.goto('/home');
  await bia.page.goto('/home');
  await expect(chatBar(bia.page, 1)).toBeVisible();

  // Ana takes Bia off her list: Bia stops seeing her.
  await page.goto('/settings?tab=chat');
  await expect(page.getByRole('heading', { name: 'na lista do bate-papo (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'tirar da lista' }).click();
  await expect(page.getByRole('heading', { name: 'fora da lista (1)' })).toBeVisible();
  await expect(chatBar(bia.page, 0)).toBeVisible();

  // All friends see her: Bia sees her again.
  await page.getByLabel('todos os meus amigos').check();
  await page.getByRole('button', { name: 'salvar' }).click();
  await expect(page.getByText('Suas configurações foram salvas.')).toBeVisible();
  await expect(chatBar(bia.page, 1)).toBeVisible();
});
