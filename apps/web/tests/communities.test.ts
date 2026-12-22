import { expect, type Page, test } from '@playwright/test';
import { linkReceivedBy } from './mailbox.ts';
import { newMember, secondPerson } from './member.ts';

test.use({ locale: 'pt-BR' });

type NewCommunity = { name: string; access: RegExp; domain?: string; membersOnly?: boolean };

/** Fills "criar comunidade" and gives back the address of the new community's page. */
async function createCommunity(page: Page, community: NewCommunity): Promise<string> {
  await page.goto('/communities');
  await page.getByRole('link', { name: 'criar comunidade' }).click();
  await page.getByLabel('nome', { exact: true }).fill(community.name);
  await page.getByLabel('categoria').selectOption({ label: 'Comidas, bebidas e vinhos' });
  await page.getByLabel('descrição').fill('Para quem não vive sem.');
  await page.getByRole('radio', { name: community.access }).check();
  if (community.domain) await page.getByLabel('domínio do e-mail').fill(community.domain);
  if (community.membersOnly) await page.getByRole('radio', { name: /^só membros veem/ }).check();
  await page.getByRole('button', { name: 'criar comunidade' }).click();
  await expect(page.getByRole('heading', { name: community.name })).toBeVisible();
  return page.url();
}

test('a moderated community: a request, the forum, a poll, an event and a transfer', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  const name = `Pão de queijo ${Date.now()}`;
  const address = await createCommunity(page, { name, access: /^moderada/ });

  // Bia asks to join; Ana finds the request from her home.
  await bia.page.goto(address);
  await bia.page.getByRole('button', { name: 'participar' }).click();
  await expect(bia.page.getByText('Seu pedido para participar foi enviado')).toBeVisible();
  await expect(bia.page.getByText('pedido enviado', { exact: true })).toBeVisible();
  await page.goto('/home');
  await page
    .getByRole('link', { name: 'Há 1 pedido para participar das suas comunidades.' })
    .click();
  await page.getByRole('link', { name: '1 pedido para participar' }).click();
  await page.getByRole('button', { name: 'aceitar' }).click();
  await expect(page.getByText('Ninguém espera para participar.')).toBeVisible();

  // Bia opens a topic, with formatting; Ana answers it.
  await bia.page.goto(address);
  await bia.page.getByRole('link', { name: 'criar tópico' }).click();
  await bia.page.getByLabel('título').fill('Qual o melhor?');
  await bia.page.getByLabel('mensagem').fill('O da [b]Canastra[/b] <i>claro</i>');
  await bia.page.getByRole('button', { name: 'criar tópico' }).click();
  await expect(bia.page.locator('b', { hasText: 'Canastra' })).toBeVisible();
  await expect(bia.page.getByText('<i>claro</i>')).toBeVisible();
  await page.goto(address);
  await page.getByRole('link', { name: 'Qual o melhor?' }).click();
  await page.getByLabel('sua resposta').fill('Concordo!');
  await page.getByRole('button', { name: 'enviar mensagem' }).click();
  await expect(page.getByText('Concordo!')).toBeVisible();

  // A poll: one vote each, then the results.
  await page.goto(address);
  await page.getByRole('link', { name: 'criar enquete' }).click();
  await page.getByLabel('pergunta').fill('Com café?');
  await page.getByLabel('opção 1').fill('Sim');
  await page.getByLabel('opção 2').fill('Não');
  await page.getByRole('button', { name: 'criar enquete' }).click();
  await page.getByRole('radio', { name: /^Sim/ }).check();
  await page.getByRole('button', { name: 'votar' }).click();
  await expect(page.getByText('você votou')).toBeVisible();
  await bia.page.goto(page.url());
  await bia.page.getByRole('radio', { name: /^Não/ }).check();
  await bia.page.getByRole('button', { name: 'votar' }).click();
  await expect(bia.page.getByText('2 votos · você votou')).toBeVisible();

  // An event on a day still to come.
  await page.goto(address);
  await page.getByRole('link', { name: 'criar evento' }).click();
  await page.getByLabel('título').fill('Degustação');
  await page.getByLabel('data e hora').fill(`${new Date().getFullYear() + 1}-01-15T19:30`);
  await page.getByLabel('onde').fill('Belo Horizonte');
  await page.getByRole('button', { name: 'criar evento' }).click();
  await expect(page.getByText('Degustação')).toBeVisible();
  await bia.page.goto(address);
  await expect(bia.page.getByText('Degustação')).toBeVisible();
  await expect(bia.page.getByText('Belo Horizonte')).toBeVisible();

  // Someone not signed in reads what it says of itself, and no name; the forum asks to sign in.
  const guest = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  await guest.goto(address);
  await expect(guest.getByRole('heading', { name })).toBeVisible();
  await expect(guest.getByText('Ana Example')).toBeHidden();
  await guest.getByRole('link', { name: 'fórum' }).click();
  await expect(guest).toHaveURL(/^[^?]*\/(\?.*)?$/);

  // Ana makes Bia a moderator, then gives her the community.
  await page.goto(address);
  await page.getByRole('complementary').getByRole('link', { name: 'membros' }).click();
  const biaRow = page.getByRole('listitem').filter({ hasText: 'Bia Example' });
  await biaRow.getByRole('button', { name: 'conceder privilégios de moderador' }).click();
  await expect(biaRow.getByText('moderador', { exact: true })).toBeVisible();
  await biaRow.getByRole('button', { name: 'transferir a comunidade' }).click();
  await expect(page.getByText('A transferência foi enviada.')).toBeVisible();
  await bia.page.goto('/home');
  await expect(bia.page.getByText('Uma comunidade foi transferida para você.')).toBeVisible();
  await bia.page.getByRole('link', { name: 'Aceitar ou recusar esta transferência' }).click();
  await bia.page.getByRole('button', { name: 'aceitar' }).click();
  await expect(bia.page.getByText('Agora você é o dono desta comunidade.')).toBeVisible();
  await page.goto(address);
  await expect(page.getByRole('link', { name: 'Bia Example' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'editar comunidade' })).toBeHidden();
});

test('a validated community for members only lets in whoever opens the e-mailed link', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  const name = `Turma ${Date.now()}`;
  const address = await createCommunity(page, {
    name,
    access: /^validada/,
    domain: 'example.com',
    membersOnly: true,
  });
  await page.getByRole('link', { name: 'criar tópico' }).click();
  await page.getByLabel('título').fill('Reencontro');
  await page.getByLabel('mensagem').fill('Quem vem?');
  await page.getByRole('button', { name: 'criar tópico' }).click();

  // From outside, the forum stays closed.
  await bia.page.goto(address);
  await expect(bia.page.getByText('O conteúdo desta comunidade é só para membros.')).toBeVisible();
  await expect(bia.page.getByText('Reencontro')).toBeHidden();

  // Another domain is refused; Bia's own address gets the link.
  await bia.page.getByRole('button', { name: 'participar' }).click();
  await bia.page.getByLabel('seu e-mail @example.com').fill('bia@elsewhere.test');
  await bia.page.getByRole('button', { name: 'enviar link' }).click();
  await expect(bia.page.getByText('Use um e-mail @example.com.')).toBeVisible();
  await bia.page.getByLabel('seu e-mail @example.com').fill(bia.email);
  await bia.page.getByRole('button', { name: 'enviar link' }).click();
  await expect(bia.page.getByText(`Enviamos um link para ${bia.email}.`)).toBeVisible();

  // The link, opened by Ana, is not hers; opened by Bia, it lets her in.
  const link = await linkReceivedBy(bia.email, 'participar da comunidade');
  await page.goto(link);
  await page.getByRole('button', { name: 'participar' }).click();
  await expect(page.getByText('Este link não vale mais.')).toBeVisible();
  await bia.page.goto(link);
  await bia.page.getByRole('button', { name: 'participar' }).click();
  await expect(bia.page.getByText('Agora você participa desta comunidade.')).toBeVisible();
  await expect(bia.page.getByRole('link', { name: 'Reencontro' })).toBeVisible();
});
