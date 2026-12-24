import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { beforeAwake } from '../support/awake.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

const PHOTO = fileURLToPath(new URL('../../tools/sample-people/photos/01.jpg', import.meta.url));

// On a slow connection a page shows well before its scripts arrive, and people do not wait.

test('what is written and chosen before the page wakes up is kept', async ({ page, browser }) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  const main = page.getByRole('main');

  await test.step('a message', async () => {
    const send = main.getByRole('button', { name: 'enviar' });
    await beforeAwake(page, '/messages/write', async () => {
      await page.getByLabel('para').selectOption({ label: 'Bia Example' });
      await page.getByLabel('assunto').fill('Livro');
      await page.getByRole('textbox', { name: 'mensagem' }).fill('Me devolve o livro?');
      await expect(send).toBeDisabled();
    });
    await send.click();
    await expect(page.getByText('Sua mensagem foi enviada.')).toBeVisible();
    await page.getByRole('row').filter({ hasText: 'Livro' }).getByRole('link').last().click();
    await expect(page.getByText('Me devolve o livro?')).toBeVisible();
  });

  await test.step('a scrap', async () => {
    const send = page.getByRole('button', { name: 'enviar recado' });
    await beforeAwake(page, `/scraps?uid=${bia.uid}`, async () => {
      await main.getByRole('textbox').first().fill('Passei para dar um oi');
      await expect(send).toBeDisabled();
    });
    await send.click();
    await expect(main.getByRole('listitem').getByText('Passei para dar um oi')).toBeVisible();
  });

  await test.step('a testimonial', async () => {
    await beforeAwake(page, `/testimonials/write?uid=${bia.uid}`, () =>
      main.getByRole('textbox').fill('Gente boa'),
    );
    await expect(page.getByText('restam 1.015 caracteres')).toBeVisible();
  });

  await test.step('a question to friends', async () => {
    await beforeAwake(page, '/questions', async () => {
      await page.getByLabel('O que você quer saber?').fill('Onde tem uma pizza boa?');
      await page.getByRole('radio', { name: /^perguntar a amigos escolhidos/ }).check();
    });
    await expect(page.getByRole('button', { name: 'comida' })).toBeVisible();
    await expect(page.getByLabel('Bia Example')).toBeVisible();
    await expect(page.getByLabel('O que você quer saber?')).toHaveValue('Onde tem uma pizza boa?');
  });

  await test.step('who sees an album', async () => {
    await beforeAwake(page, '/photos?create=1', async () => {
      await page
        .getByLabel('compartilhar com')
        .selectOption({ label: 'somente os amigos selecionados' });
    });
    await expect(page.getByLabel('Bia Example')).toBeVisible();
  });

  await test.step('who may ask to be a friend', async () => {
    await beforeAwake(page, '/settings?tab=privacy', () =>
      page.getByRole('radio', { name: 'só pessoas destes países:' }).check(),
    );
    await expect(page.getByLabel('adicionar um país')).toBeVisible();
  });

  await test.step('the photo of the profile', async () => {
    await beforeAwake(page, '/profile/edit', () =>
      main.locator('input[type=file]').setInputFiles(PHOTO),
    );
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});

test('the same in a community: its rules, a poll and an event', async ({ page }) => {
  await newMember(page, 'Ana');

  await beforeAwake(page, '/community/create', async () => {
    await page.getByLabel('nome', { exact: true }).fill(`Pomar ${Date.now()}`);
    await page.getByLabel('categoria').selectOption({ label: 'Comidas, bebidas e vinhos' });
    await page.getByLabel('descrição').fill('Fruta no pé.');
    await page.getByRole('radio', { name: /^validada/ }).check();
    await page.getByLabel('mostrar "ver notícias" na página da comunidade').check();
  });
  await expect(page.getByLabel('notícias personalizadas')).toBeVisible();
  await page.getByLabel('domínio do e-mail').fill('example.com');
  await page.getByRole('radio', { name: /^pública/ }).check();
  await page.getByRole('button', { name: 'criar comunidade' }).click();
  await expect(page.getByRole('heading', { name: /^Pomar/ }).first()).toBeVisible();
  const { search } = new URL(page.url());

  await beforeAwake(page, `/community/polls/new${search}`, () =>
    page.getByLabel('a enquete termina em uma data').check(),
  );
  await expect(page.getByLabel('termina em', { exact: true })).toBeVisible();

  const create = page.getByRole('button', { name: 'criar evento' });
  await beforeAwake(page, `/community/events/new${search}`, async () => {
    await page.getByLabel('título').fill('Colheita');
    await page.getByLabel('data e hora').fill(`${new Date().getFullYear() + 1}-01-15T09:30`);
    await page.getByLabel('onde').fill('No quintal');
    await expect(create).toBeDisabled();
  });
  await create.click();
  await expect(page.getByRole('link', { name: 'Colheita' })).toBeVisible();
});
