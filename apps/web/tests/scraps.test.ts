import { expect, type Page, test } from '@playwright/test';
import { receivedBy } from './mailbox.ts';
import { befriend, newMember, secondPerson } from './member.ts';

test.use({ locale: 'pt-BR' });

test('two friends exchange scraps, and the count changes while the page is open', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  // Ana keeps her scrapbook open; nothing reloads it.
  await page.goto('/scraps');
  await expect(page.getByRole('heading', { name: 'Minha página de recados (0)' })).toBeVisible();
  await page.evaluate(() => {
    (window as { notReloaded?: boolean }).notReloaded = true;
  });

  // Bia writes, with a colour and a smiley, and sees it as it will look first.
  await bia.page.goto(`/scraps?uid=${ana.uid}`);
  await scrapBox(bia.page).fill('[red]Oi[/red] <b>Ana</b> [:)]');
  await bia.page.getByRole('button', { name: 'visualizar' }).click();
  await expect(bia.page.getByText('Visualização:')).toBeVisible();
  await bia.page.getByRole('button', { name: 'enviar recado' }).click();
  await expect(bia.page.getByRole('heading', { name: /\(1\)$/ })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Minha página de recados (1)' })).toBeVisible();
  expect(await page.evaluate(() => (window as { notReloaded?: boolean }).notReloaded)).toBe(true);
  const scrap = page.getByRole('listitem').filter({ hasText: 'Bia Example' });
  await expect(scrap.locator('.scrap-red')).toHaveText('Oi');
  await expect(scrap.locator('b')).toHaveText('Ana');
  await expect(scrap.getByRole('img').last()).toHaveAttribute('src', '/img/smileys/smile.png');
  await receivedBy(ana.email, 1, 'deixou um recado');

  // Bia, a friend with a page open, can also be answered in the chat.
  await scrap.getByRole('button', { name: 'Responder com bate-papo' }).click();
  await expect(page.getByRole('region', { name: 'bate-papo com Bia Example' })).toBeVisible();

  // Ana answers from her page: it goes to Bia's, and both see the conversation.
  await scrap.getByRole('button', { name: 'Responder', exact: true }).click();
  await scrap.getByRole('textbox').fill('Oi Bia!');
  await scrap.getByRole('button', { name: 'enviar', exact: true }).click();
  await expect(scrap.getByText('Resposta enviada para a página de recados de Bia.')).toBeVisible();

  await bia.page.goto('/scraps');
  await bia.page.getByRole('button', { name: 'Exibir essa conversa' }).click();
  const conversation = bia.page.getByRole('dialog', { name: 'Minha conversa com Ana' });
  await expect(conversation.getByRole('listitem')).toHaveText([
    /Bia Example:\s*Oi Ana/,
    /Ana Example:\s*Oi Bia!/,
  ]);
});

test('HTML only between friends; whoever wrote, or the owner, deletes', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  await bia.page.goto(`/scraps?uid=${ana.uid}`);
  await scrapBox(bia.page).fill('Oi <b>Ana</b>');
  await bia.page.getByRole('button', { name: 'enviar recado' }).click();
  await expect(
    bia.page.getByText(
      'Este recado com conteúdo elaborado não foi postado. HTML apenas para amigos: tire o HTML do texto ou adicione Ana como amigo.',
    ),
  ).toBeVisible();

  // As text, it goes; two clicks at once still make one scrap.
  await scrapBox(bia.page).fill('Oi Ana, tudo bem?');
  const send = bia.page.getByRole('button', { name: 'enviar recado' });
  await Promise.all([send.click(), send.click()]);
  await scrapBox(bia.page).fill('Outro recado');
  await send.click();
  await expect(bia.page.getByRole('heading', { name: /\(2\)$/ })).toBeVisible();

  // Bia deletes what she wrote, but there is nothing for her to delete of anyone else.
  bia.page.on('dialog', (dialog) => dialog.accept());
  await expect(bia.page.getByRole('checkbox')).toHaveCount(0);
  await bia.page
    .getByRole('listitem')
    .filter({ hasText: 'Outro recado' })
    .getByRole('button', { name: 'apagar' })
    .click();
  await expect(bia.page.getByRole('heading', { name: /\(1\)$/ })).toBeVisible();

  // Ana chooses all and deletes them.
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/scraps');
  await page.getByRole('button', { name: 'Todos' }).click();
  await page.getByRole('button', { name: 'excluir recados selecionados' }).click();
  await expect(page.getByRole('heading', { name: 'Minha página de recados (0)' })).toBeVisible();
  await expect(page.getByText('Você ainda não tem recados.')).toBeVisible();
});

function scrapBox(page: Page) {
  return page.getByPlaceholder('digite o texto ou cole HTML (HTML apenas para amigos)');
}
