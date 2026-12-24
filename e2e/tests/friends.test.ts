import { expect, test } from '@playwright/test';
import { newAddress, receivedBy } from '../support/mailbox.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

test('friends go into a group together, onto the map and among the bookmarks', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  const cia = await secondPerson(browser, 'Cia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  await befriend(cia.page, page, ana.uid, 'Cia');
  await befriend(bia.page, cia.page, cia.uid, 'Bia');

  await page.goto('/friends');
  await page.getByLabel('escolher Bia Example').check();
  await page.getByLabel('escolher Cia Example').check();
  await page.getByLabel('ações').selectOption({ label: 'família' });
  await page.getByRole('button', { name: 'aplicar' }).click();
  await expect(page.getByText('Seus amigos agora estão no grupo família.')).toBeVisible();
  await expect(page.getByRole('complementary').getByText('(2)')).toBeVisible();

  await page.getByRole('link', { name: 'mapa dos amigos' }).click();
  await expect(page.getByRole('main').getByText('Bia Example').first()).toBeVisible();

  // On Bia's profile, Cia is a friend of both; the menu keeps Bia at hand.
  await page.goto(`/profile?uid=${bia.uid}`);
  const mutual = page.getByRole('region', { name: /amigos em comum/ });
  await expect(mutual.getByRole('link', { name: 'Cia' }).first()).toBeVisible();
  await expect(async () => {
    await page.getByText('mais »').first().click();
    await page.getByRole('button', { name: 'adicionar aos favoritos' }).click({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByText('está nos seus favoritos')).toBeAttached();
  await page.goto('/lists?list=bookmarks');
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Bia Example' }).last(),
  ).toBeVisible();
});

test('a new fan is told of in a message, and shows on the page of fans', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  await bia.page.goto('/friends');
  await bia.page.getByRole('button', { name: 'fã' }).click();
  await expect(bia.page.getByRole('button', { name: 'fã' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await expect(async () => {
    await page.goto('/messages');
    await expect(page.getByText('Bia Example virou seu fã')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await page.goto('/fans');
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Bia Example' }).last(),
  ).toBeVisible();
});

test('several people are invited at once, after a wrong address is put right', async ({ page }) => {
  await newMember(page, 'Ana');
  const [one, other] = [newAddress(), newAddress()];
  await page.goto('/friends/invite');
  await page.getByLabel('e-mails:').fill(`${one}, sem-arroba`);
  await page.getByLabel('mensagem:').fill('Vem pro orkut dos amigos');
  const send = page.getByRole('main').getByRole('button', { name: 'enviar' });
  await send.click();
  await expect(page.getByText(/Confira estes endereços.*sem-arroba/)).toBeVisible();

  await page.getByLabel('e-mails:').fill(`${one}\n${other}`);
  await send.click();
  await expect(page.getByText('2 convites enviados.')).toBeVisible();
  await receivedBy(one, 1);
  await receivedBy(other, 1);
});
