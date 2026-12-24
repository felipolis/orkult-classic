import { expect, test } from '@playwright/test';
import { awake } from '../support/awake.ts';
import { newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

test('a message and a friend request reported as spam wait in one folder, until deleted', async ({
  page,
  browser,
}) => {
  page.on('dialog', (dialog) => dialog.accept());
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await bia.page.goto(`/messages/write?uid=${ana.uid}`);
  await awake(bia.page.getByLabel('assunto'));
  await bia.page.getByLabel('assunto').fill('Ganhe dinheiro');
  await bia.page.getByRole('textbox', { name: 'mensagem' }).fill('Clique já');
  await bia.page.getByRole('main').getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Sua mensagem foi enviada.')).toBeVisible();
  await bia.page.goto(`/friends/add?uid=${ana.uid}`);
  await bia.page.getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('aguardando aprovação')).toBeVisible();

  await page.goto('/messages');
  await page.getByRole('link', { name: 'Ganhe dinheiro' }).click();
  await page.getByRole('button', { name: 'denunciar spam' }).click();
  await expect(page.getByText('A mensagem foi denunciada e está na pasta spam.')).toBeVisible();
  await expect(page.getByText('Ganhe dinheiro')).toBeHidden();

  await page.goto('/home');
  await page
    .getByRole('form', { name: 'Bia Example' })
    .getByRole('button', { name: 'denunciar spam' })
    .click();
  await expect(
    page.getByText('O pedido de amizade foi denunciado e agora está aqui.'),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText('Bia Example')).toBeVisible();
  await page.goto('/home');
  await expect(page.getByText('novos pedidos de amizade')).toBeHidden();
  // Nothing tells Bia.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByText('aguardando aprovação')).toBeVisible();

  await page.goto('/spam?tab=requests');
  await page.getByLabel('Selecionar o pedido de Bia Example').check();
  await page.getByRole('button', { name: 'excluir pedidos selecionados' }).click();
  await expect(page.getByText('Não há pedidos de amizade na pasta spam.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'mensagens', exact: true }).click();
  await page.getByRole('link', { name: 'Ganhe dinheiro' }).click();
  await page.getByRole('button', { name: 'apagar para sempre' }).click();
  await expect(page.getByText('Não há mensagens na pasta spam.')).toBeVisible();
});
