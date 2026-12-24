import { expect, test } from '@playwright/test';
import { linkReceivedBy } from '../support/mailbox.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

const DAY_MS = 24 * 60 * 60 * 1000;

test('a friend’s status and birthday reach the home, live, and hiding takes the update away', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const ana = await newMember(page, 'Ana');
  // Bia's birthday is tomorrow, where the browser is.
  const tomorrow = new Date(Date.now() + DAY_MS);
  const bia = await secondPerson(browser, 'Bia', {
    day: tomorrow.getDate(),
    month: tomorrow.getMonth() + 1,
  });
  await befriend(bia.page, page, ana.uid, 'Bia');

  await page.goto('/home');
  const birthdays = page.getByRole('region', { name: 'próximos aniversários' });
  await expect(birthdays.getByText('Bia Example')).toBeVisible();
  const updates = page.getByRole('region', { name: /atualizações dos meus amigos/ });
  await expect(updates.getByText('Seus amigos não tiveram atualizações')).toBeVisible();

  // Bia sets a status; Ana's home shows it without being reloaded.
  await bia.page.goto('/profile');
  await bia.page
    .getByText('Defina seu status aqui')
    .locator('..')
    .getByRole('link', { name: 'editar' })
    .click();
  await bia.page.getByLabel('status').fill('[b]Na praia[/b] [:)]');
  await bia.page.getByRole('button', { name: 'salvar' }).click();
  await expect(updates.getByText('Bia Example mudou o status:')).toBeVisible({ timeout: 20_000 });
  await expect(updates.locator('b', { hasText: 'Na praia' })).toBeVisible();

  // Bia's profile leads to her updates alone; whoever is no friend finds none.
  await page.goto(`/profile?uid=${bia.uid}`);
  await page.getByRole('complementary').getByRole('link', { name: 'atualizações' }).click();
  await expect(page.getByText('Bia Example mudou o status:')).toBeVisible();

  // Bia hides it from "minhas atualizações": it leaves Ana's updates too.
  await bia.page.goto('/updates/mine');
  await expect(bia.page.getByText('Bia Example mudou o status:')).toBeVisible();
  await bia.page.getByRole('button', { name: 'ocultar' }).click();
  await expect(bia.page.getByText('Você não teve atualizações nos últimos 30 dias.')).toBeVisible();
  await page.goto('/updates');
  await expect(
    page.getByText('Seus amigos não tiveram atualizações nos últimos 30 dias.'),
  ).toBeVisible();
});

test('the link at the end of an e-mail turns that kind off, after a click', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  await bia.page.goto(`/scraps?uid=${ana.uid}`);
  await bia.page.getByRole('textbox').last().fill('Oi Ana!');
  await bia.page.getByRole('button', { name: 'enviar recado' }).click();
  const link = await linkReceivedBy(ana.email, 'deixou um recado');
  expect(link).toContain('/unsubscribe?t=');

  // Opening the link turns nothing off; the button does, signed out or not.
  const stranger = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  await stranger.goto(link);
  await page.goto('/settings?tab=notifications');
  await expect(page.getByLabel('e-mail: alguém deixar um recado para mim')).toBeChecked();
  await stranger.getByRole('button', { name: 'não receber mais' }).click();
  await expect(stranger.getByRole('status')).toContainText(
    'você não vai mais receber um e-mail quando alguém deixar um recado para mim',
  );
  await page.reload();
  await expect(page.getByLabel('e-mail: alguém deixar um recado para mim')).not.toBeChecked();

  // A link changed by hand opens nothing.
  await stranger.goto(`${link.slice(0, -2)}xx`);
  await stranger.getByRole('button', { name: 'não receber mais' }).click();
  await expect(stranger.getByText('Este link não é válido.')).toBeVisible();
});
