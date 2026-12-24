import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { receivedBy } from '../support/mailbox.ts';
import { newMember, secondPerson } from '../support/member.ts';

/** One of the photos made for the sample people. */
const SAMPLE_PHOTO = fileURLToPath(
  new URL('../../tools/sample-people/photos/01.jpg', import.meta.url),
);

test.use({ locale: 'pt-BR' });

test('two people become friends and put each other in groups', async ({ page, browser }) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  // Bia finds Ana's profile and asks, with a message and its counter.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await bia.page.getByRole('link', { name: 'adicionar como amigo' }).click();
  await bia.page.getByRole('textbox').fill('Oi Ana, do curso de inglês!');
  await expect(bia.page.getByText('seu texto contém 27 caracteres')).toBeVisible();
  await bia.page.getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('aguardando aprovação')).toBeVisible();
  await receivedBy(ana.email, 1, 'pedido de amizade');

  // Ana sees it on the home page and says yes, putting Bia in "escola".
  await page.goto('/home');
  const request = page.getByRole('form', { name: 'Bia Example' });
  await expect(request.getByText('Oi Ana, do curso de inglês!')).toBeVisible();
  await request.getByLabel('escola').check();
  await request.getByRole('button', { name: 'sim' }).click();
  await expect(page.getByText('novos pedidos de amizade')).toBeHidden();
  await expect(friendsBox(page).getByText('Bia', { exact: true })).toBeVisible();

  await page.goto('/friends');
  await page.getByRole('link', { name: 'escola', exact: true }).click();
  await expect(page.getByRole('main').getByText('Bia Example')).toBeVisible();

  // On Bia's side it is a friendship too.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByText('aguardando aprovação')).toBeHidden();
  await expect(friendsBox(bia.page).getByText('Bia', { exact: true })).toBeVisible();
});

test('asking each other at the same moment makes one friendship', async ({ page, browser }) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  await Promise.all([askFrom(page, bia.uid), askFrom(bia.page, ana.uid)]);

  await page.goto('/friends');
  await expect(page.getByText('1 - 1 de 1')).toBeVisible();
  await bia.page.goto('/home');
  await expect(bia.page.getByText('novos pedidos de amizade')).toBeHidden();
  await expect(friendsBox(bia.page).getByText('Ana', { exact: true })).toBeVisible();
});

test('whom Ana ignores cannot reach her, and an ex-friend leaves both lists', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  await page.goto(`/profile?uid=${bia.uid}`);
  await page.getByRole('button', { name: 'mais »' }).hover();
  await page.getByRole('button', { name: 'ignorar' }).click();
  // Until the page comes back, the menu under the pointer is still the old one.
  await expect(async () => {
    await page.getByRole('button', { name: 'mais »' }).hover();
    await expect(page.getByRole('button', { name: 'parar de ignorar' })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass();

  // Bia is not told: her request seems sent, but never arrives.
  await askFrom(bia.page, ana.uid);
  await expect(bia.page.getByText('aguardando aprovação')).toBeVisible();
  await page.goto('/home');
  await expect(page.getByText('novos pedidos de amizade')).toBeHidden();

  await page.goto('/lists?list=ignored');
  const stopIgnoring = page.getByRole('button', { name: 'parar de ignorar' });
  await stopIgnoring.click();
  await expect(stopIgnoring).toBeHidden();
  await askFrom(page, bia.uid);
  await page.goto(`/profile?uid=${bia.uid}`);
  await expect(page.getByText('aguardando aprovação')).toBeHidden();

  await page.goto(`/friends?edit=${bia.uid}`);
  await page.getByRole('button', { name: 'excluir Bia dos meus amigos' }).click();
  await expect(page.getByText('Você ainda não tem amigos.')).toBeVisible();
  await bia.page.goto('/friends');
  await expect(bia.page.getByText('Você ainda não tem amigos.')).toBeVisible();
});

test('a photo sent from the site is seen by others, and a text file is refused', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await page.goto('/profile/edit');
  const photo = page.getByLabel('Escolha uma foto');

  await photo.setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('no'),
  });
  await expect(page.getByText('Este arquivo não é uma foto JPG, GIF ou PNG.')).toBeVisible();

  // Choosing a photo opens the box that crops it (Help 57818).
  await photo.setInputFiles(SAMPLE_PHOTO);
  await page
    .getByRole('dialog', { name: 'cortar foto' })
    .getByRole('button', { name: 'cortar foto' })
    .click();
  await expect(page.getByRole('img', { name: 'Ana Example' }).first()).toHaveAttribute(
    'src',
    /\/photos\//,
    { timeout: 20_000 },
  );

  await bia.page.goto(`/profile?uid=${ana.uid}`);
  const shown = bia.page.getByRole('img', { name: 'Ana Example' }).first();
  await expect(shown).toHaveAttribute('src', /\/photos\//);
  // Drawn, not only named: the picture arrives a moment after the page.
  await expect
    .poll(() => shown.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
});

test('a stranger sees only what the owner shows to everyone', async ({ page, browser }) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  await page.goto('/profile/edit');
  await page.getByLabel('Quem vê: data de nascimento:').selectOption({ label: 'só eu' });
  await page.getByRole('button', { name: 'atualizar' }).click();
  await expect(page).toHaveURL('/profile');
  await page.goto('/profile?seenAs=4');
  await expect(page.getByText('aniversário')).toBeHidden();

  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByRole('heading', { name: 'Ana Example' })).toBeVisible();
  await expect(bia.page.getByText('aniversário')).toBeHidden();

  // The visit of today is counted tomorrow.
  await page.goto('/home');
  await expect(page.getByText(/Desde .+ \d{4}: 0, Semana passada: 0, Ontem: 0/)).toBeVisible();

  // Nobody, and a number too big to be anybody.
  for (const uid of ['999999999', '9999999999999999999']) {
    await bia.page.goto(`/profile?uid=${uid}`);
    await expect(bia.page.getByText('Página não encontrada')).toBeVisible();
  }
});

async function askFrom(page: Page, uid: string): Promise<void> {
  await page.goto(`/friends/add?uid=${uid}`);
  await page.getByRole('button', { name: 'enviar' }).click();
  await expect(page).toHaveURL(`/profile?uid=${uid}`);
}

function friendsBox(page: Page) {
  return page.getByRole('region', { name: /amigos \(\d+\)/ });
}
