import { createServer, type Server } from 'node:http';
import { expect, type Page, test } from '@playwright/test';
import { receivedBy } from '../support/mailbox.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

test('each field shows only to whom its key allows, and the status to everyone', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  await page.goto('/profile');
  await page
    .getByText('Defina seu status aqui')
    .locator('..')
    .getByRole('link', { name: 'editar' })
    .click();
  await page.getByLabel('status').fill('Studying for finals');
  await page.getByRole('button', { name: 'salvar' }).click();
  await expect(page.getByText('Studying for finals')).toBeVisible();

  await page.goto('/profile/edit?tab=contact');
  await page.getByLabel('telefone residencial', { exact: true }).fill('+55 21 2222-0000');
  await page.getByLabel('quem vê: telefone residencial').selectOption({ label: 'amigos' });
  await page.getByLabel('telefone celular', { exact: true }).fill('+55 21 99999-0000');
  await page.getByLabel('quem vê: telefone celular').selectOption({ label: 'só eu' });
  await page.getByRole('button', { name: 'atualizar' }).click();
  await expect(page.getByText('+55 21 99999-0000')).toBeVisible();

  const full = `/profile?uid=${ana.uid}&full=1`;
  await bia.page.goto(full);
  await expect(bia.page.getByText('Studying for finals')).toBeVisible();
  await expect(bia.page.getByText('+55 21 2222-0000')).toBeHidden();

  await befriend(bia.page, page, ana.uid, 'Bia');
  await bia.page.goto(full);
  await expect(bia.page.getByText('+55 21 2222-0000')).toBeVisible();
  await expect(bia.page.getByText('+55 21 99999-0000')).toBeHidden();
});

test('the wishlist is written from the profile, and only friends read it', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await page.goto('/profile');
  await page
    .getByText('lista de presentes:')
    .locator('..')
    .getByRole('link', { name: 'editar' })
    .click();
  await page.getByLabel('lista de presentes', { exact: true }).fill('Um violão');
  await page.getByRole('button', { name: 'atualizar' }).click();
  await expect(page.getByText('Um violão')).toBeVisible();

  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(bia.page.getByText('lista de presentes')).toBeHidden();
  await befriend(bia.page, page, ana.uid, 'Bia');
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByText('Um violão')).toBeVisible();
});

test('a friend writes a testimonial, which shows once accepted, and becomes a fan', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await bia.page.getByRole('link', { name: 'criar depoimento' }).click();
  await bia.page.getByRole('textbox').fill('A Ana é a melhor colega de turma.');
  await bia.page.getByRole('button', { name: 'enviar' }).click();
  await receivedBy(ana.email, 1, 'escreveu um depoimento');

  await page.goto('/testimonials');
  await page.getByRole('button', { name: 'aceitar' }).click();
  await expect(page.getByRole('button', { name: 'aceitar' })).toHaveCount(0);
  await page.goto('/profile');
  await expect(page.getByText('A Ana é a melhor colega de turma.')).toBeVisible();

  await bia.page.goto('/friends');
  const fan = bia.page.getByRole('button', { name: 'fã' });
  const saved = bia.page.waitForResponse(
    (answer) => answer.request().method() === 'POST' && answer.url().endsWith('/friends'),
  );
  await fan.click();
  await expect(fan).toHaveAttribute('aria-pressed', 'true');
  // Saved at once, without a page of its own: it is still on after a reload.
  await saved;
  await bia.page.reload();
  await expect(fan).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/profile');
  await expect(page.getByRole('listitem').filter({ hasText: 'fãs' })).toHaveText(/fãs\s*1$/);
});

test("two people on each other's paqueras are both told, and a teaser arrives once a day", async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await fillPersonalTab(page);
  await fillPersonalTab(bia.page);

  await addToCrushes(bia.page, ana.uid);
  await addToCrushes(page, bia.uid);
  await receivedBy(ana.email, 1, 'paqueras');
  await receivedBy(bia.email, 1, 'paqueras');

  await bia.page.goto(`/teaser?uid=${ana.uid}`);
  await bia.page.getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Sua cantada foi enviada para Ana.')).toBeVisible();
  await receivedBy(ana.email, 1, 'cantada');

  await bia.page.goto(`/teaser?uid=${ana.uid}`);
  await bia.page.getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Tente de novo amanhã')).toBeVisible();

  // The lists stay private: Ana's page says nothing of Bia's.
  await page.goto('/lists');
  await expect(page.getByRole('main').getByText('Bia Example')).toBeVisible();
});

test.describe('feeds', () => {
  let server: Server;
  let site: string;

  test.beforeAll(async () => {
    server = createServer((_, response) => {
      response.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' });
      response.end(`<?xml version="1.0"?><rss version="2.0"><channel>
        <title>Ana's travel notes</title><link>https://travel.example.com/</link>
        <item><title>A weekend in Paraty</title><link>https://travel.example.com/paraty</link>
        <pubDate>Sat, 13 Dec 2008 10:00:00 GMT</pubDate></item></channel></rss>`);
    });
    // Perfil reads feeds from this computer only at this address, as its .env.development allows.
    await new Promise<void>((resolve) => server.listen(4797, '127.0.0.1', resolve));
    site = 'http://127.0.0.1:4797';
  });

  test.afterAll(() => server.close());

  test('a feed shows its title on the profile and its items to the friends', async ({
    page,
    browser,
  }) => {
    const ana = await newMember(page, 'Ana');
    const bia = await secondPerson(browser, 'Bia');

    await page.goto('/feeds');
    await page.getByLabel('URL:').fill('http://localhost:4732/');
    await page.getByRole('button', { name: 'adicionar' }).click();
    await expect(page.getByText('Digite uma URL de feed válida.')).toBeVisible();
    await page.getByLabel('URL:').fill(`${site}/travel.xml`);
    await page.getByRole('button', { name: 'adicionar' }).click();
    await expect(page.getByRole('main').getByText("Ana's travel notes")).toBeVisible();

    // Friends see the feeds by default; a stranger does not.
    await bia.page.goto(`/profile?uid=${ana.uid}`);
    await expect(bia.page.getByRole('link', { name: "Ana's travel notes" })).toBeHidden();
    await befriend(bia.page, page, ana.uid, 'Bia');
    await bia.page.goto(`/profile?uid=${ana.uid}`);
    await bia.page.getByRole('link', { name: "Ana's travel notes" }).click();
    await expect(bia.page.getByRole('link', { name: 'A weekend in Paraty' })).toBeVisible();
    await expect(bia.page.getByRole('link', { name: 'ver site' })).toHaveAttribute(
      'href',
      'https://travel.example.com/',
    );
  });
});

async function fillPersonalTab(page: Page) {
  await page.goto('/profile/edit?tab=personal');
  await page.getByLabel('frase do perfil').fill('Always smiling');
  await page.getByRole('button', { name: 'atualizar' }).click();
  await expect(page).toHaveURL(/full=1/);
}

async function addToCrushes(page: Page, uid: string) {
  await page.goto(`/profile?uid=${uid}`);
  await page.getByRole('button', { name: 'mais »' }).hover();
  await page.getByRole('button', { name: 'adicionar a paqueras' }).click();
  // The page comes again with the answer, and the menu closes with it.
  await expect(async () => {
    await page.getByRole('button', { name: 'mais »' }).hover();
    await expect(page.getByText('está nas suas paqueras')).toBeVisible({ timeout: 1_000 });
  }).toPass();
}
