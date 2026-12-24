import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { choosePhotos } from '../support/choose-photos.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

const SAMPLE_PHOTO = fileURLToPath(
  new URL('../../tools/sample-people/albums/beach-sunset.jpg', import.meta.url),
);

/** A day still to come, as the date field takes it. */
function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

const guests = (page: Page) => page.getByRole('complementary');
const eventsBox = (page: Page) => page.getByRole('region', { name: 'eventos', exact: true });

test('an invitation from a friend: answer, photos, a change and the cancellation', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  // On Bia's events, Ana invites her: Bia is the guest from the start.
  await page.goto(`/events?uid=${bia.uid}`);
  const form = page.getByRole('region', { name: 'convidar Bia para um evento' });
  await expect(form.getByText('Bia Example', { exact: true })).toBeVisible();
  await form.getByLabel('título').fill('Churrasco <b>da turma</b>');
  await form.getByRole('button', { name: 'mudar' }).first().click();
  await form.getByLabel('público, todos podem ver, mas só os convidados participam').click();
  await form.getByLabel('data').fill(inDays(3));
  await form.getByLabel('hora').fill('13:00');
  await form.getByRole('button', { name: 'mais detalhes' }).click();
  await form.getByLabel('onde').fill('Rua das Flores, 10');
  await form.getByLabel('detalhes').fill('Traga [b]carne[/b] [:)]');
  await form.getByRole('button', { name: 'criar evento' }).click();

  // The page of the event, as the capture of 2008: the facts, and Ana among the confirmed.
  await expect(page.getByRole('heading', { name: 'Churrasco <b>da turma</b>' })).toBeVisible();
  const eventUrl = page.url();
  await expect(
    page.getByText('público, todos podem ver, mas só os convidados participam'),
  ).toBeVisible();
  await expect(page.getByText('Rua das Flores, 10')).toBeVisible();
  await expect(page.locator('b', { hasText: 'carne' })).toBeVisible();
  await expect(guests(page).getByRole('heading', { name: 'confirmados (1)' })).toBeVisible();
  await expect(guests(page).getByRole('heading', { name: 'não responderam (1)' })).toBeVisible();

  // Left open, the page of the event would show Ana the answer, and her home would not tell her.
  await page.goto('/profile');

  // Bia finds the invitation on her home, opens it and says yes.
  await bia.page.goto('/home');
  await expect(eventsBox(bia.page)).toContainText('Ana Example convidou você para');
  await eventsBox(bia.page).getByRole('link', { name: 'Churrasco <b>da turma</b>' }).click();
  await bia.page.getByRole('button', { name: 'sim', exact: true }).click();
  await expect(guests(bia.page).getByRole('heading', { name: 'confirmados (2)' })).toBeVisible();
  await expect(bia.page.getByRole('button', { name: 'sim', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Opened, the invitation leaves her box.
  await bia.page.goto('/home');
  await expect(eventsBox(bia.page)).toBeHidden();

  // Ana hears of the answer on her home, and that Bia is going, in her friends' updates.
  await page.goto('/home');
  await expect(eventsBox(page)).toContainText('1 nova resposta em');
  await expect(async () => {
    await page.reload();
    await expect(page.getByText('Bia Example vai a')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });

  // Going, Bia adds a photo; it shows on the event with her name.
  await bia.page.goto(eventUrl);
  await bia.page.getByRole('link', { name: 'enviar fotos' }).click();
  await choosePhotos(bia.page, SAMPLE_PHOTO);
  await bia.page.getByRole('button', { name: 'enviar fotos' }).click();
  await expect(bia.page.getByText('1 foto enviada.')).toBeVisible();
  const photos = page.getByRole('region', { name: 'fotos do evento' });
  await expect(async () => {
    await page.goto(eventUrl);
    await expect(photos.getByRole('link', { name: 'Bia Example' })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });

  // Ana moves it an hour later: Bia is told on her home.
  await page.getByRole('main').getByRole('link', { name: 'editar', exact: true }).click();
  await page.getByLabel('hora').fill('14:00');
  await page.getByRole('button', { name: 'salvar' }).click();
  await expect(page.getByText('14:00')).toBeVisible();
  await bia.page.goto('/home');
  await expect(eventsBox(bia.page)).toContainText('Ana Example mudou');

  // Cancelling asks to be sure; then the event stays, marked, with its photos.
  await page.getByRole('main').getByRole('link', { name: 'editar', exact: true }).click();
  await page.getByLabel('Sim, quero cancelar este evento').check();
  await page.getByRole('button', { name: 'cancelar evento' }).click();
  await expect(page.getByText('Este evento foi cancelado.')).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('link', { name: 'editar', exact: true }),
  ).toBeHidden();
  await expect(photos.getByRole('link', { name: 'Bia Example' })).toBeVisible();
  await bia.page.goto('/home');
  await expect(eventsBox(bia.page)).toContainText('Ana Example cancelou');
  await bia.page.goto(eventUrl);
  await expect(bia.page.getByRole('button', { name: 'sim', exact: true })).toBeHidden();
});

test('a private event does not exist for whoever was not invited; an open one is joined', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  const make = async (title: string, privacy: string) => {
    await page.goto('/events');
    const form = page.getByRole('region', { name: 'criar evento' });
    await form.getByLabel('título').fill(title);
    await form.getByRole('button', { name: 'mudar' }).first().click();
    await form.getByLabel(privacy).click();
    await form.getByLabel('data').fill(inDays(2));
    await form.getByRole('button', { name: 'criar evento' }).click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    return page.url();
  };
  const secret = await make('Surpresa', 'privado, só os convidados podem ver e participar');
  const open = await make('Pelada no parque', 'aberto, todos podem ver e participar');

  // Not invited, Bia gets the page of an address that does not exist.
  await bia.page.goto(secret);
  await expect(bia.page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  // Nor does it show on Ana's week; the open one does.
  await bia.page.goto(`/events?uid=${ana.uid}`);
  await expect(bia.page.getByRole('link', { name: 'Surpresa' })).toBeHidden();
  await expect(bia.page.getByRole('link', { name: 'Pelada no parque' })).toBeVisible();

  // The open one: Bia joins by herself and comes in as going.
  await bia.page.goto(open);
  await bia.page.getByRole('button', { name: 'participar' }).click();
  await expect(guests(bia.page).getByRole('heading', { name: 'confirmados (2)' })).toBeVisible();
  await expect(bia.page.getByRole('button', { name: 'participar' })).toBeHidden();

  // In English, the same page has the words of 2008.
  await bia.page.getByRole('button', { name: 'orkult in English' }).click();
  await expect(bia.page.getByText('open, anyone can see and join')).toBeVisible();
  await expect(guests(bia.page).getByRole('heading', { name: 'confirmed (2)' })).toBeVisible();
  await expect(bia.page.getByRole('region', { name: 'event photos' })).toBeVisible();
});
