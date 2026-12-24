import { expect, type Page, test } from '@playwright/test';
import { awake } from '../support/awake.ts';
import { linkReceivedBy } from '../support/mailbox.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

type NewCommunity = { name: string; access: RegExp; domain?: string; membersOnly?: boolean };

/** Fills "criar comunidade" and gives back the address of the new community's page. */
async function createCommunity(page: Page, community: NewCommunity): Promise<string> {
  await page.goto('/communities');
  await page.getByRole('link', { name: 'criar comunidade' }).click();
  await page.getByLabel('nome', { exact: true }).fill(community.name);
  await page.getByLabel('categoria').selectOption({ label: 'Comidas, bebidas e vinhos' });
  await page.getByLabel('descrição').fill('Para quem não vive sem.');
  await awake(page.getByRole('radio', { name: community.access }));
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
  await page.getByRole('button', { name: 'sim' }).click();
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
  await page.getByLabel('opção 1', { exact: true }).fill('Sim');
  await page.getByLabel('opção 2', { exact: true }).fill('Não');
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
  await awake(page.getByLabel('data e hora'));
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
  await biaRow.getByRole('link', { name: 'gerenciar Bia' }).click();
  await page.getByRole('button', { name: 'conceder privilégios de moderador' }).click();
  await expect(page.getByText('Os privilégios foram alterados.')).toBeVisible();
  await page.getByRole('button', { name: 'transferir a comunidade' }).click();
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
  await expect(page.getByText('Quem vem?')).toBeVisible();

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

test('the owner looks after a community: anonymous posts, spam, everything of one person, a ban', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  page.on('dialog', (dialog) => dialog.accept());
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  const address = await createCommunity(page, { name: `Fusca ${Date.now()}`, access: /^pública/ });

  // Ana calls Bia, who joins from the notice.
  await page.getByRole('complementary').getByRole('link', { name: 'convidar amigos' }).click();
  await expect(page.getByLabel('Bia Example')).toBeVisible();
  // On a slow computer a friend can be ticked before the page wakes up: the tick counts too.
  const awake = Promise.withResolvers<void>();
  await page.route('**/*.js*', async (route) => {
    await awake.promise;
    await route.continue();
  });
  await page.reload({ waitUntil: 'commit' });
  await page.getByLabel('Bia Example').check();
  awake.resolve();
  await expect(page.getByText('1 de 50 escolhidos')).toBeVisible();
  await page.unroute('**/*.js*');
  await page.getByRole('button', { name: 'convidar', exact: true }).click();
  await expect(page.getByText('Seus convites foram enviados.')).toBeVisible();
  await bia.page.goto(address);
  await bia.page.getByRole('button', { name: 'participar' }).click();
  await expect(bia.page.getByText('Agora você participa desta comunidade.')).toBeVisible();

  // An anonymous topic says nothing of who wrote it, not even in the page itself.
  await openTopic(bia.page, address, 'Segredo', true);
  await page.goto(bia.page.url());
  await expect(page.getByText('anônimo', { exact: true })).toBeVisible();
  expect(await page.getByRole('main').innerHTML()).not.toContain(bia.uid);

  // Two topics reported together leave the forum.
  await openTopic(bia.page, address, 'Compre já 1');
  await openTopic(bia.page, address, 'Compre já 2');
  await page.goto(address);
  await page.getByRole('complementary').getByRole('link', { name: 'fórum' }).click();
  for (const title of ['Compre já 1', 'Compre já 2']) {
    await page.getByRole('row').filter({ hasText: title }).getByRole('checkbox').check();
  }
  await page.getByRole('button', { name: 'denunciar spam' }).click();
  await expect(page.getByText('Foi denunciado como spam e removido da comunidade.')).toBeVisible();
  await expect(page.getByText('Compre já')).toHaveCount(0);

  // Everything Bia wrote goes, after a question; the anonymous topic stays.
  await openTopic(bia.page, address, 'Minha coleção');
  await page.goto(bia.page.url());
  await page.getByRole('link', { name: 'gerenciar Bia' }).first().click();
  await page.getByRole('link', { name: 'excluir todas as mensagens deste usuário' }).click();
  await page.getByRole('button', { name: 'sim' }).click();
  await expect(page.getByText('Todas as mensagens dessa pessoa foram excluídas.')).toBeVisible();
  await page.goto(address);
  await expect(page.getByRole('link', { name: 'Minha coleção' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Segredo' })).toBeVisible();

  // Banned, Bia cannot come back until Ana lets her.
  await page.getByRole('complementary').getByRole('link', { name: 'membros' }).click();
  await page.getByRole('link', { name: 'gerenciar Bia' }).click();
  await page.getByRole('button', { name: 'banir da comunidade' }).click();
  await expect(page.getByText('Essa pessoa foi banida e não pode entrar de novo.')).toBeVisible();
  await bia.page.goto(address);
  await expect(bia.page.getByText('você foi banido desta comunidade')).toBeVisible();
  await expect(bia.page.getByRole('button', { name: 'participar' })).toHaveCount(0);
  await page.getByRole('button', { name: 'cancelar banimento' }).click();
  await expect(
    page.getByText('Essa pessoa não está mais banida e pode entrar de novo.'),
  ).toBeVisible();
  await bia.page.reload();
  await expect(bia.page.getByRole('button', { name: 'participar' })).toBeVisible();
});

test('a poll with several answers and comments, and an event seen before it is saved', async ({
  page,
}) => {
  await newMember(page, 'Ana');
  const address = await createCommunity(page, {
    name: `Quintal ${Date.now()}`,
    access: /^pública/,
  });

  await page.getByRole('link', { name: 'criar enquete' }).click();
  await page.getByLabel('pergunta').fill('Que frutas você come no pé?');
  for (const [place, fruit] of ['Manga', 'Jabuticaba'].entries()) {
    await page.getByLabel(`opção ${place + 1}`, { exact: true }).fill(fruit);
  }
  await page.getByLabel('permitir mais de uma resposta').check();
  await page.getByRole('button', { name: 'criar enquete' }).click();
  await page.getByRole('checkbox', { name: 'Manga' }).check();
  await page.getByRole('checkbox', { name: 'Jabuticaba' }).check();
  await page.getByRole('checkbox', { name: /^meu voto fica visível/ }).check();
  await page.getByRole('button', { name: 'votar' }).click();
  await expect(page.getByText('você votou')).toBeVisible();
  await page.getByRole('main').getByRole('textbox').last().fill('Do quintal da minha avó');
  await page.getByRole('button', { name: 'publicar comentário' }).click();
  await expect(page.getByText('Do quintal da minha avó')).toBeVisible();
  await expect(page.getByText('votou em Manga e Jabuticaba')).toBeVisible();

  await page.goto(address);
  await page.getByRole('link', { name: 'criar evento' }).click();
  await page.getByLabel('título').fill('Colheita');
  await page.getByLabel('data e hora').fill(`${new Date().getFullYear() + 1}-01-15T09:30`);
  await page.getByLabel('onde').fill('No quintal');
  await page.getByLabel('detalhes').fill('Traga uma [b]cesta[/b]');
  await awake(page.getByRole('button', { name: 'visualizar' }));
  await page.getByRole('button', { name: 'visualizar' }).click();
  await expect(page.locator('b', { hasText: 'cesta' })).toBeVisible();
  await page.getByRole('button', { name: 'criar evento' }).click();
  await page.getByRole('link', { name: 'Colheita' }).click();
  await page.getByRole('link', { name: 'editar evento' }).click();
  await awake(page.getByLabel('data e hora'));
  await page.getByLabel('título').fill('Grande colheita');
  await page.getByRole('button', { name: 'salvar' }).click();
  await expect(page.getByRole('main').getByText('Grande colheita').first()).toBeVisible();
});

async function openTopic(page: Page, address: string, title: string, anonymous = false) {
  await page.goto(address);
  await page.getByRole('link', { name: 'criar tópico' }).click();
  await page.getByLabel('título').fill(title);
  await page.getByLabel('mensagem', { exact: true }).fill(`Sobre: ${title}`);
  if (anonymous) await page.getByLabel('postar anonimamente').check();
  await page.getByRole('button', { name: 'criar tópico' }).click();
  await expect(page.getByText(`Sobre: ${title}`)).toBeVisible();
}

test('people come in together, one helps as co-owner, and the community finds its things', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await newMember(page, 'Ana');
  const [bia, cia] = [await secondPerson(browser, 'Bia'), await secondPerson(browser, 'Cia')];
  const stamp = Date.now();
  const other = `Vizinhos ${stamp}`;
  await createCommunity(page, { name: other, access: /^pública/ });
  const address = await createCommunity(page, { name: `Horta ${stamp}`, access: /^moderada/ });

  for (const { page: asking } of [bia, cia]) {
    await asking.goto(address);
    await asking.getByRole('button', { name: 'participar' }).click();
    await expect(asking.getByText('Seu pedido para participar foi enviado')).toBeVisible();
  }
  await page.goto(address.replace('/community?', '/community/requests?'));
  await page.getByRole('button', { name: 'aceitar todos' }).click();
  await expect(page.getByText('Ninguém espera para participar.')).toBeVisible();

  // As co-owner, Bia edits the community but cannot delete it.
  await page.goto(address.replace('/community?', '/community/members?'));
  await page.getByRole('link', { name: 'gerenciar Bia' }).click();
  await page.getByRole('button', { name: 'tornar co-dono' }).click();
  await expect(page.getByRole('button', { name: 'deixar de ser co-dono' })).toBeVisible();
  await bia.page.goto(address);
  await bia.page.getByRole('link', { name: 'editar comunidade' }).click();
  await expect(bia.page.getByLabel('nome', { exact: true })).toHaveValue(`Horta ${stamp}`);
  await expect(bia.page.getByRole('heading', { name: 'apagar comunidade' })).toBeHidden();

  // The other community, once the search knows it, goes beside this one.
  await expect(async () => {
    await page.goto(
      `${address.replace('/community?', '/community/related?')}&q=${encodeURIComponent(other)}`,
    );
    await expect(page.getByRole('main').getByRole('link', { name: other }).last()).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  await page.getByRole('main').getByRole('button', { name: 'adicionar' }).first().click();
  const related = page.getByRole('region', { name: 'comunidades relacionadas' });
  await expect(page).toHaveURL(address);
  await expect(related.getByRole('link', { name: other }).last()).toBeVisible();
  await related.getByRole('button', { name: `remover ${other}` }).click();
  await expect(related.getByRole('link', { name: other })).toHaveCount(0);

  await openTopic(page, address, 'Tomates na varanda');
  await expect(async () => {
    await page.goto(`${address.replace('/community?', '/community/search?')}&q=tomates`);
    await expect(page.getByRole('link', { name: 'Tomates na varanda' })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
});
