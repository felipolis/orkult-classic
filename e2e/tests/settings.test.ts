import { expect, test } from '@playwright/test';
import { linkReceivedBy, newAddress } from '../support/mailbox.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

test('the notices go to another address once its link is opened, and the login stays', async ({
  page,
}) => {
  const ana = await newMember(page, 'Ana');
  const address = newAddress();
  await page.goto('/profile/edit?tab=contact');
  await page.locator('#contact-email').getByRole('link', { name: 'editar' }).click();
  await page.getByLabel('novo e-mail principal').fill(address);
  await page.locator('#contact-email').getByRole('button', { name: 'atualizar' }).click();
  await expect(page.getByText(`Enviamos um link para ${address}.`)).toBeVisible();
  await expect(page.locator('#contact-email').getByText(ana.email)).toBeVisible();

  await page.goto(await linkReceivedBy(address, 'e-mail'));
  await page.getByRole('main').getByRole('button', { name: 'confirmar' }).click();
  await expect(page.getByText('Pronto! Os avisos do orkult agora chegam')).toBeVisible();
  await page.goto('/profile/edit?tab=contact');
  await expect(page.locator('#contact-email').getByText(address)).toBeVisible();
  await expect(page.getByRole('navigation').getByText(ana.email)).toBeVisible();
});

test('whoever is outside the profile, or the chosen countries, gets less of it', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  const save = page.getByRole('main').getByRole('button', { name: 'salvar' });
  await page.goto('/settings?tab=privacy');
  await page.getByLabel('informações do perfil').selectOption({ label: 'amigos' });
  await page.getByLabel('só pessoas destes países:').check();
  await page.getByLabel('adicionar um país').selectOption({ label: 'Portugal' });
  await save.click();
  await expect(page.getByText('Suas configurações foram salvas.')).toBeVisible();

  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(
    bia.page.getByText('Ana mostra o resto do perfil só para algumas pessoas.'),
  ).toBeVisible();
  // Nor by typing the address of the page that the link opened.
  await bia.page.goto(`/communities?uid=${ana.uid}`);
  await expect(
    bia.page.getByText('Ana mostra as comunidades só para algumas pessoas.'),
  ).toBeVisible();

  // Bia is in Brazil: she has to know the address of Ana.
  await bia.page.goto(`/friends/add?uid=${ana.uid}`);
  await bia.page.getByLabel('e-mail:').fill('outra@example.com');
  await bia.page.getByRole('main').getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Este não é o e-mail de Ana.')).toBeVisible();
  await bia.page.getByLabel('e-mail:').fill(ana.email);
  await bia.page.getByRole('main').getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('aguardando aprovação')).toBeVisible();
});

test('a scrap shows in the corner of any page, unless Ana turned that off', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');
  const write = async (text: string) => {
    await bia.page.goto(`/scraps?uid=${ana.uid}`);
    await bia.page.getByRole('main').getByRole('textbox').first().fill(text);
    await bia.page.getByRole('button', { name: 'enviar recado' }).click();
    await expect(bia.page.getByText(text)).toBeVisible();
  };
  const alert = page.getByRole('status', { name: 'Recado novo' });

  await page.goto('/communities');
  await page.waitForLoadState('networkidle');
  await write('Olha só isso');
  await expect(alert.getByText('Olha só isso')).toBeVisible({ timeout: 15_000 });

  await page.goto('/settings?tab=notifications');
  await page.getByLabel('mostrar um alerta no canto da página').uncheck();
  await page.getByRole('main').getByRole('button', { name: 'salvar' }).click();
  await expect(page.getByText('Suas configurações foram salvas.')).toBeVisible();
  await page.goto('/communities');
  await page.waitForLoadState('networkidle');
  await write('E mais isso');
  await page.waitForTimeout(3_000);
  await expect(alert).toBeHidden();
});

test('a letter with the key of the browser opens each part of the site', async ({ page }) => {
  await newMember(page, 'Ana');
  // As the keyboard sends it: the browser looks for the letter without its modifiers.
  const keyboard = await page.context().newCDPSession(page);
  for (const [key, address] of [
    ['p', '/profile'],
    ['s', '/scraps'],
    ['b', '/friends'],
    ['c', '/communities'],
    ['h', '/home'],
  ] as const) {
    await keyboard.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      modifiers: 1,
      key,
      text: key,
      unmodifiedText: key,
      windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0),
    });
    await expect(page).toHaveURL(address);
  }
});
