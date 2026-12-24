import { randomUUID } from 'node:crypto';
import { Role } from '@orkult/contracts/staff';
import { expect, type Page, test } from '@playwright/test';
import { befriend, newMember, secondPerson, uniqueName } from '../support/member.ts';
import { asStaff, openCaseOf } from '../support/staff.ts';

test.use({ locale: 'pt-BR' });

/** The site of Marble Jar, the studio of the apps, which pnpm dev serves; a query makes the card one of its own. */
const STUDIO_SITE = 'http://127.0.0.1:4703';

test('an app goes from its developer, through the staff, to the directory and off the air', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const dev = await newMember(page, uniqueName('Dev'));
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, dev.uid, 'Bia');
  const card = `${STUDIO_SITE}/pipoca/card.xml?e2e=${randomUUID()}`;
  const cardUrl = `${card}&developer=${dev.uid}`;

  // A card that does not name Dev is not Dev's to send.
  await page.goto('/apps/developers');
  await expect(page.getByText(`<Param name="id">${dev.uid}</Param>`)).toBeVisible();
  await page.getByLabel('Endereço do cartão:').fill(card);
  await page.getByRole('button', { name: 'enviar aplicativo' }).click();
  await expect(page.getByRole('status')).toContainText('não traz o seu código');

  // Dev sends the card; until the staff approve it, only Dev sees the app.
  await page.getByLabel('Endereço do cartão:').fill(cardUrl);
  await page.getByRole('button', { name: 'enviar aplicativo' }).click();
  await expect(page.getByText('Aplicativo enviado.')).toBeVisible();
  const sent = page.getByRole('listitem').filter({ hasText: cardUrl });
  await expect(sent.getByText('esperando a equipe')).toBeVisible();
  const appId = new URL(
    (await sent.getByRole('link', { name: 'testar' }).getAttribute('href')) ?? '',
    'http://x',
  ).searchParams.get('id');
  expect((await bia.page.goto(`/app/info?id=${appId}`))?.status()).toBe(404);

  await asStaff(browser, Role.ROLE_MODERATOR, async (panel) => {
    // The staff refuse it, and must say why; Dev reads the reason and sends the card again.
    await panel.goto('/apps');
    await waiting(panel, cardUrl).getByRole('button', { name: 'recusar' }).click();
    await expect(panel.getByText('Para recusar, escreva o motivo.')).toBeVisible();
    await waiting(panel, cardUrl)
      .getByLabel(/Motivo da recusa/)
      .fill('Falta uma descrição.');
    await waiting(panel, cardUrl).getByRole('button', { name: 'recusar' }).click();
    await expect(panel.getByRole('status')).toContainText('Recusado:');
    await page.reload();
    await expect(sent.getByText('Motivo: Falta uma descrição.')).toBeVisible();
    await sent.getByRole('button', { name: 'ler o cartão de novo' }).click();
    await expect(page.getByText('Cartão lido de novo.')).toBeVisible();

    // Approved, it is in the directory and its search for everyone.
    await panel.goto('/apps');
    await waiting(panel, cardUrl).getByRole('button', { name: 'aprovar' }).click();
    await expect(panel.getByRole('status')).toHaveText(
      'Aprovado: o aplicativo já está no diretório.',
    );
    await expect(async () => {
      await bia.page.goto('/apps?q=pipoca');
      await expect(
        bia.page
          .getByRole('region', { name: /resultados para/ })
          .locator(`a[href="/app/info?id=${appId}"]`),
      ).toBeVisible({ timeout: 1 });
    }).toPass({ timeout: 20_000 });
  });

  // Bia adds it and uses it in its frame; Dev, her friend, sees what it posted.
  await bia.page.goto(`/app/info?id=${appId}`);
  await bia.page.getByRole('button', { name: 'adicionar aplicativo' }).click();
  await expect(bia.page).toHaveURL(new RegExp(`/app\\?id=${appId}`));
  const pipoca = bia.page.frameLocator('iframe[title="Aplicativo Pipoca"]');
  await pipoca.getByLabel('Nome do filme').fill('Central do Brasil');
  await pipoca.getByRole('button', { name: 'anotar' }).click();
  await expect(pipoca.getByText('“Central do Brasil” está na sua lista.')).toBeVisible();
  await expect(async () => {
    await page.goto('/home');
    await expect(page.getByText('Central do Brasil')).toBeVisible({ timeout: 1 });
  }).toPass({ timeout: 20_000 });

  // On her profile she puts its box under the testimonials, where it stays.
  await bia.page.goto('/profile');
  const boxes = bia.page.getByRole('heading', { name: /Pipoca|depoimentos/ });
  await expect(boxes).toHaveText([/Pipoca/, /depoimentos/]);
  const kept = bia.page.waitForResponse(
    (answer) => answer.request().postData()?.includes(`["testimonials","app-${appId}"`) ?? false,
  );
  await bia.page.getByRole('button', { name: 'mover Pipoca para baixo' }).press('Enter');
  await kept;
  await bia.page.reload();
  await expect(boxes).toHaveText([/depoimentos/, /Pipoca/]);

  // Bia reports it; the staff remove it, and it is gone for everyone.
  await bia.page.goto(`/app/info?id=${appId}`);
  await bia.page.getByRole('link', { name: 'denunciar este aplicativo' }).click();
  await bia.page.getByLabel('o aplicativo manda spam ou pede minha senha').check();
  await bia.page
    .getByRole('region', { name: 'denunciar abuso' })
    .getByRole('button', { name: 'enviar' })
    .click();
  await expect(bia.page.getByText('Obrigado. Sua denúncia foi enviada.')).toBeVisible();
  await asStaff(browser, Role.ROLE_MODERATOR, async (panel) => {
    await openCaseOf(panel, `${dev.firstName} Example`);
    await panel.getByRole('button', { name: 'pegar o caso' }).click();
    await panel.getByLabel('remover o conteúdo').check();
    await panel.getByRole('button', { name: 'decidir' }).click();
    await expect(panel.getByText('Decidido:')).toBeVisible();
  });

  await expect(async () => {
    expect((await bia.page.goto(`/app/info?id=${appId}`))?.status()).toBe(404);
  }).toPass({ timeout: 20_000 });
  await page.goto('/apps/developers');
  await expect(sent.getByText('retirado do orkult')).toBeVisible();
});

/** The app in the queue of the staff, by its card. */
function waiting(staff: Page, cardUrl: string) {
  return staff.getByRole('listitem').filter({ hasText: cardUrl });
}

test('the site of the studio shows its apps in two languages and sends people to the directory', async ({
  page,
}) => {
  await newMember(page, uniqueName('Gui'));
  await page.goto(STUDIO_SITE);
  await page.getByRole('link', { name: /Xis ou Bola/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Xis ou Bola' })).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(`${STUDIO_SITE}/en/xis-ou-bola/`);
  await page.getByRole('link', { name: 'Add on orkult' }).click();
  await expect(page).toHaveURL(/\/apps\?q=Xis\+ou\+Bola$/);
  // Orkult shows the pictures of the apps from their own site.
  const picture = await page.request.get(`${STUDIO_SITE}/xis-ou-bola/logo.png`, {
    headers: { 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'image' },
  });
  expect(picture.ok()).toBe(true);
});

test('the application of the manual, copied as it is, runs inside Orkult', async ({ page }) => {
  const dev = await newMember(page, uniqueName('Rui'));
  await page.goto('/apps/developers');
  await page.getByRole('link', { name: 'manual do desenvolvedor' }).click();
  const file = (name: string) =>
    page
      .getByRole('figure')
      .filter({ has: page.getByText(name, { exact: true }) })
      .locator('pre')
      .innerText();
  expect(await file('card.xml')).toContain(`<Param name="id">${dev.uid}</Param>`);
  const files: Record<string, string> = {
    'canvas.html': await file('canvas.html'),
    'app.js': await file('app.js'),
    'orkult.js': await (await page.request.get('/kit/orkult.js')).text(),
  };

  // Orkult reads cards from the studio's site alone here, so the sample takes the place of Mimos.
  await page.goto('/apps/developers');
  await page
    .getByLabel('Endereço do cartão:')
    .fill(`${STUDIO_SITE}/mimos/card.xml?e2e=${randomUUID()}&developer=${dev.uid}`);
  await page.getByRole('button', { name: 'enviar aplicativo' }).click();
  await page.getByRole('link', { name: 'Mimos' }).click();
  await page.route(`${STUDIO_SITE}/mimos/*`, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1) ?? '';
    const contentType = name.endsWith('.js') ? 'text/javascript' : 'text/html';
    return files[name] ? route.fulfill({ contentType, body: files[name] }) : route.continue();
  });
  await page.getByRole('button', { name: 'adicionar aplicativo' }).click();
  const sample = page.frameLocator('iframe[title="Aplicativo Mimos"]');
  await expect(sample.getByRole('heading')).toHaveText(`${dev.firstName} Example: 0`);
  await sample.getByRole('button', { name: '+1' }).click();
  await expect(sample.getByRole('heading')).toHaveText(`${dev.firstName} Example: 1`);
  await page.reload();
  await expect(sample.getByRole('heading')).toHaveText(`${dev.firstName} Example: 1`);
});
