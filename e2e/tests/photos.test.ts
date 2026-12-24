import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { awake } from '../support/awake.ts';
import { choosePhotos } from '../support/choose-photos.ts';
import { receivedBy } from '../support/mailbox.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

const PHOTO = fileURLToPath(new URL('../fixtures/photo.jpg', import.meta.url));
const MAILPIT = 'http://localhost:4725/api/v1';

test('an album for friends: a friend sees it, is tagged and comments; a stranger does not', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  const cia = await secondPerson(browser, 'Cia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  const albumUrl = await createAlbum(page, 'Praia', 'somente meus amigos');
  await upload(page);

  // Ana tags Bia; Bia hears of it by e-mail.
  await page.getByRole('link', { name: 'Praia' }).last().click();
  // A click before the page wakes up does nothing, as anywhere on the site.
  await expect(async () => {
    await page.getByRole('button', { name: 'adicionar marcação' }).click({ timeout: 1000 });
    await expect(page.getByLabel('quem é?')).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByLabel('quem é?').selectOption({ label: 'Bia Example' });
  await page.getByRole('button', { name: 'marcar' }).click();
  await expect(page.getByText(/Nesta foto:\s*Bia Example/)).toBeVisible();
  await receivedBy(bia.email, 1, 'marcou você em uma foto');

  // Bia finds it among the photos with her, and comments.
  await bia.page.goto('/photos?tab=of');
  await bia.page.getByRole('link', { name: 'foto sem legenda' }).click();
  await bia.page.getByLabel('Seu comentário').fill('Que lugar lindo [:)]');
  await bia.page.getByRole('button', { name: 'postar comentário' }).click();
  await expect(bia.page.getByText('Que lugar lindo')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Que lugar lindo')).toBeVisible();
  await page.goto('/home');
  const comments = page.getByRole('region', { name: 'comentários nas minhas fotos' });
  await expect(comments.getByText('Que lugar lindo')).toBeVisible();

  // Cia is no friend: the album is not there for her, not even by its address.
  await cia.page.goto(`/photos?uid=${ana.uid}`);
  await expect(cia.page.getByText('Nenhum álbum para ver aqui.')).toBeVisible();
  const answer = await cia.page.goto(albumUrl);
  expect(answer?.status()).toBe(404);
});

test('a shared link opens the album signed out, until the contact is removed', async ({
  page,
  browser,
}) => {
  await newMember(page, 'Ana');
  const albumUrl = await createAlbum(page, 'Casamento', 'somente meus amigos');
  await upload(page);

  const address = `grandma-${Date.now()}@example.com`;
  await page.getByRole('link', { name: 'compartilhar álbum' }).click();
  await page.getByLabel('para').fill(address);
  await page
    .getByRole('region', { name: /Compartilhar álbum/ })
    .getByRole('button', { name: 'enviar' })
    .click();
  await expect(page.getByText('Convites enviados.')).toBeVisible();
  const [id] = await receivedBy(address, 1, 'compartilhado com você');
  const { Text } = await (await fetch(`${MAILPIT}/message/${id}`)).json();
  const link = (Text as string).match(/http:\S+\?k=[\w-]+/)?.[0] ?? '';

  // Someone with no account opens it.
  const guest = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
  await guest.goto(link);
  await expect(guest.getByText('Ana Example compartilhou este álbum com você.')).toBeVisible();
  await expect(guest.getByRole('img', { name: 'Casamento' }).first()).toBeVisible();

  // Removed, the link opens nothing; the album itself is still closed to strangers.
  await page.getByRole('button', { name: `Remover ${address}` }).click();
  await expect(page.getByText('nenhum contato')).toBeVisible();
  expect((await guest.goto(link))?.status()).toBe(404);
  await guest.goto(albumUrl);
  await expect(guest).toHaveURL('/');
});

test('several photos at once, then their captions, the cover and the order', async ({ page }) => {
  await newMember(page, 'Ana');
  const albumUrl = await createAlbum(page, 'Viagem', 'todos');

  // Three are chosen and one of them removed before they go.
  const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/jpeg', buffer });
  const photo = await readFile(PHOTO);
  await choosePhotos(page, [file('a.jpg', photo), file('b.jpg', photo), file('c.jpg', photo)]);
  await page.getByRole('button', { name: 'remover c.jpg' }).click();
  await expect(page.getByText('você ainda pode escolher: 98')).toBeVisible();
  await page.getByRole('button', { name: 'enviar fotos' }).click();
  await expect(page.getByText('2 fotos enviadas.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'fotos escolhidas' })).toBeEmpty();
  await expect(page.getByText('preparando…')).toHaveCount(0, { timeout: 30_000 });

  await page.getByRole('link', { name: 'editar todas as fotos' }).click();
  await page.getByLabel('legenda').first().fill('Praia');
  await page.getByLabel('legenda').last().fill('Serra');
  await page.getByLabel('usar como capa do álbum').last().check();
  await page.getByRole('button', { name: 'salvar' }).click();
  await expect(page).toHaveURL(albumUrl);
  await expect(page.getByText('Serra')).toBeVisible();

  // Dragged, the second photo goes first and stays there.
  await page.getByRole('link', { name: 'reordenar fotos' }).click();
  const names = () =>
    page
      .getByRole('main')
      .getByRole('listitem')
      .getByRole('img')
      .evaluateAll((images) => images.map((image) => image.getAttribute('alt')));
  await awake(page.getByRole('main').getByRole('listitem').first());
  expect(await names()).toEqual(['Praia', 'Serra']);
  await page
    .getByRole('img', { name: 'Serra' })
    .locator('xpath=ancestor::li')
    .dragTo(page.getByRole('img', { name: 'Praia' }).locator('xpath=ancestor::li'));
  await expect.poll(names).toEqual(['Serra', 'Praia']);
  await expect(async () => {
    await page.reload();
    expect(await names()).toEqual(['Serra', 'Praia']);
  }).toPass({ timeout: 10_000 });
});

test('a scrap with a photo, and a favorite video on the profile', async ({ page, browser }) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  // The photo goes to Ana's album of scraps; the scrap names it.
  await page.goto(`/scraps?uid=${bia.uid}`);
  await page.getByRole('button', { name: 'adicionar foto' }).click();
  await page.getByLabel('Meu computador').setInputFiles(PHOTO);
  await expect(page.getByText('(vai junto com o recado)')).toBeVisible();
  await page.getByRole('button', { name: 'enviar recado' }).click();
  await expect(page.getByRole('heading', { name: /\(1\)$/ })).toBeVisible();
  // Until Mídia prepared it, the scrap says so.
  await expect(async () => {
    await bia.page.goto('/scraps');
    await expect(bia.page.getByRole('img', { name: 'Foto do recado' })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass();
  await page.goto('/photos');
  await expect(page.getByRole('link', { name: 'Fotos dos recados' }).last()).toBeVisible();

  // A video of YouTube, with the title YouTube gives it.
  await page.goto('/videos');
  // It is the real YouTube: when it is slow, the page says to try again, and one does.
  await expect(async () => {
    await page.getByLabel('endereço do vídeo no YouTube').fill('https://youtu.be/jNQXAC9IVRw');
    await page.getByRole('button', { name: 'adicionar vídeo' }).click();
    await expect(page.getByText('Me at the zoo').first()).toBeVisible();
  }).toPass({ timeout: 25_000 });

  // Videos are for friends unless Ana says otherwise.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByText('vídeos recentes de Ana')).toBeHidden();
  await befriend(bia.page, page, ana.uid, 'Bia');
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByText('vídeos recentes de Ana')).toBeVisible();
});

/** Makes an album and leaves the page on it; gives its address back. */
async function createAlbum(page: Page, title: string, audience: string): Promise<string> {
  await page.goto('/photos?create=1');
  await page.getByLabel('título').fill(title);
  await page.getByLabel('compartilhar com').selectOption({ label: audience });
  await page.getByRole('button', { name: 'criar álbum' }).click();
  await expect(page).toHaveURL(/\/album\?aid=/);
  return page.url();
}

/** Sends the photo to the album open on the page and waits for its sizes. */
async function upload(page: Page): Promise<void> {
  await choosePhotos(page, PHOTO);
  await page.getByRole('button', { name: 'enviar fotos' }).click();
  await expect(page.getByText('1 foto enviada.')).toBeVisible();
  await expect(page.getByText('preparando…')).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole('img', { name: /Praia|Casamento/ }).first()).toBeVisible();
}
