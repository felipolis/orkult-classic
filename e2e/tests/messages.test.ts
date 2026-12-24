import { expect, test } from '@playwright/test';
import { awake } from '../support/awake.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

test('a message reaches someone who is no friend, the count changes live, and they answer', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  // Ana keeps her home open; nothing reloads it.
  await page.goto('/home');
  await expect(page.getByRole('link', { name: 'mensagens', exact: true })).toBeVisible();
  await page.evaluate(() => {
    (window as { notReloaded?: boolean }).notReloaded = true;
  });

  // Bia writes from Ana's profile, with a style and a smiley; two clicks send it once.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await bia.page.getByRole('link', { name: 'enviar mensagem' }).click();
  await expect(bia.page.getByText('Ana Example', { exact: true })).toBeVisible();
  await awake(bia.page.getByLabel('assunto'));
  await bia.page.getByLabel('assunto').fill('Festa junina');
  await bia.page
    .getByRole('textbox', { name: 'mensagem' })
    .fill('Vem [b]sábado[/b]? <i>Leva</i> pamonha [:)]');
  const send = bia.page.getByRole('main').getByRole('button', { name: 'enviar' });
  await Promise.all([send.click(), send.click()]);
  await expect(bia.page.getByText('Sua mensagem foi enviada.')).toBeVisible();
  await expect(bia.page.getByRole('row').filter({ hasText: 'Festa junina' })).toHaveCount(1);

  await expect(page.getByRole('link', { name: 'mensagens (1)' })).toBeVisible();
  expect(await page.evaluate(() => (window as { notReloaded?: boolean }).notReloaded)).toBe(true);

  // Unread in bold; opening it reads it, rendered as the scraps are, never as HTML.
  await page.getByRole('link', { name: 'mensagens (1)' }).click();
  await expect(page.getByText('caixa de entrada (1)')).toBeVisible();
  await page.getByRole('link', { name: 'Festa junina' }).click();
  await expect(page.getByRole('heading', { name: 'Festa junina' })).toBeVisible();
  await expect(page.locator('b', { hasText: 'sábado' })).toBeVisible();
  await expect(page.getByText('<i>Leva</i> pamonha')).toBeVisible();
  await expect(page.getByRole('link', { name: 'mensagens', exact: true })).toBeVisible();

  // Ana answers: to Bia, about the same.
  await page.getByRole('link', { name: 'responder' }).click();
  await awake(page.getByLabel('assunto'));
  await expect(page.getByLabel('assunto')).toHaveValue('Re: Festa junina');
  await page.getByRole('textbox', { name: 'mensagem' }).fill('Vou sim!');
  await page.getByRole('main').getByRole('button', { name: 'enviar' }).click();
  await expect(page.getByText('Sua mensagem foi enviada.')).toBeVisible();

  await bia.page.goto('/messages');
  await expect(bia.page.getByRole('row').filter({ hasText: 'Re: Festa junina' })).toContainText(
    'Ana Example',
  );
});

test('to the trash, then for good; one person’s copy never takes the other’s', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  // Bia chooses Ana among her friends.
  await bia.page.goto('/messages/write');
  await bia.page.getByLabel('para').selectOption({ label: 'Ana Example' });
  await awake(bia.page.getByLabel('assunto'));
  await bia.page.getByLabel('assunto').fill('Livro');
  await bia.page.getByRole('textbox', { name: 'mensagem' }).fill('Me devolve o livro?');
  await bia.page.getByRole('main').getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Sua mensagem foi enviada.')).toBeVisible();

  // Ana marks it read, then sends it to the trash.
  await page.goto('/messages');
  const line = page.getByRole('row').filter({ hasText: 'Livro' });
  await line.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'marcar como lida' }).click();
  await expect(page.getByText('caixa de entrada (1)')).toBeHidden();
  await line.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'apagar' }).click();
  await expect(page.getByText('Nenhuma mensagem na sua caixa de entrada.')).toBeVisible();

  // From the trash it goes for good, once asked.
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('link', { name: 'lixeira' }).click();
  await page.getByRole('row').filter({ hasText: 'Livro' }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'apagar para sempre' }).click();
  await expect(page.getByText('A lixeira está vazia.')).toBeVisible();

  // Bia still has what she sent.
  await bia.page.goto('/messages?folder=sent');
  await expect(bia.page.getByRole('row').filter({ hasText: 'Livro' })).toContainText('Ana Example');
});
