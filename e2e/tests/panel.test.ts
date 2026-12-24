import { Role } from '@orkult/contracts/staff';
import { STAFF_PASSWORD } from '@orkult/sample-people/staff';
import { fromBase32 } from '@orkult/staff/base32';
import { codeOf, stepAt } from '@orkult/staff/totp';
import { expect, type Page, test } from '@playwright/test';
import { linkReceivedBy, newAddress } from '../support/mailbox.ts';
import { newMember, PASSWORD } from '../support/member.ts';
import { asStaff, comeIn, PANEL } from '../support/staff.ts';

test.use({ locale: 'pt-BR' });

test('an administrator invites a moderator, who comes in with the phone and is removed', async ({
  browser,
}) => {
  const email = newAddress();
  await asStaff(browser, Role.ROLE_ADMINISTRATOR, async (admin) => {
    await admin.getByRole('link', { name: 'Equipe' }).click();
    // Only who is below: an administrator makes no other.
    await expect(admin.getByLabel('papel').getByRole('option')).toHaveText(['moderador(a)']);
    await admin.getByLabel('e-mail').fill(email);
    await admin.getByRole('button', { name: 'convidar' }).click();
    await expect(admin.getByRole('status')).toContainText('Convite enviado.');
    const row = admin.getByRole('row').filter({ hasText: email });
    await expect(row).toContainText('convidado(a), ainda não entrou');

    // Invited twice: told so, with the address still there.
    await admin.getByLabel('e-mail').fill(email);
    await admin.getByRole('button', { name: 'convidar' }).click();
    await expect(admin.getByText('já foi convidado')).toBeVisible();
    await expect(admin.getByLabel('e-mail')).toHaveValue(email);

    const context = await browser.newContext({ baseURL: PANEL, locale: 'pt-BR' });
    const duda = await context.newPage();
    const link = await linkReceivedBy(email, 'convidou você para a equipe');
    await duda.goto(link);
    const key = await duda.locator('code').innerText();
    const phone = fromBase32(key.replaceAll(' ', ''));

    // An easy password is refused with the reason, and does not spend the link.
    await choose(duda, 'orkult-senha-1234', codeOf(phone, stepAt(Date.now())));
    await expect(duda.getByText('Esta senha é fácil de adivinhar')).toBeVisible();
    await choose(duda, STAFF_PASSWORD, codeOf(phone, stepAt(Date.now()) - 1));
    await expect(duda.getByRole('heading', { name: 'Casos abertos' })).toBeVisible();

    // A moderator has neither the record nor the team, by the menu or by the address.
    await expect(duda.getByRole('link', { name: 'Equipe' })).toHaveCount(0);
    for (const page of ['/team', '/record?de=casos', '/record?de=equipe']) {
      expect((await duda.goto(page))?.status()).toBe(404);
    }

    // Out and in again; the link no longer works.
    await duda.goto('/');
    await duda.getByRole('button', { name: 'sair' }).click();
    await comeIn(duda, email, '000000');
    await expect(duda.getByText('E-mail, senha ou código errado.')).toBeVisible();
    await comeIn(duda, email, codeOf(phone, stepAt(Date.now())));
    await expect(duda.getByRole('heading', { name: 'Casos abertos' })).toBeVisible();
    await duda.goto(link);
    await expect(duda.getByRole('heading', { name: 'Este link não vale mais' })).toBeVisible();

    // Removed, the page Duda has open is already out.
    await admin.goto('/team');
    await row.getByRole('link', { name: 'remover' }).click();
    await admin.getByRole('button', { name: 'remover da equipe' }).click();
    await expect(admin.getByRole('status')).toContainText('não entra mais');
    await expect(row).toHaveCount(0);
    await duda.goto('/');
    await expect(duda).toHaveURL('/login');
    await context.close();

    await admin.getByRole('link', { name: 'Registro' }).click();
    await admin.getByRole('navigation', { name: 'Registros' }).getByRole('link').click();
    await expect(admin.getByRole('row').filter({ hasText: 'removeu Duda' }).first()).toBeVisible();
  });
});

test('the site and its panel share nothing: neither the accounts nor the session', async ({
  page,
}) => {
  const ana = await newMember(page, 'Ana');
  // The old address of the panel is a page that does not exist.
  expect((await page.goto('/painel'))?.status()).toBe(404);

  await page.goto(PANEL);
  await expect(page).toHaveURL(`${PANEL}/login`);
  await page.getByLabel('e-mail').fill(ana.email);
  await page.getByLabel('senha').fill(PASSWORD);
  await page.getByLabel('código do telefone').fill('123456');
  await page.getByRole('button', { name: 'entrar' }).click();
  await expect(page.getByText('E-mail, senha ou código errado.')).toBeVisible();
});

/** Fills in the page of an invitation. */
async function choose(page: Page, password: string, code: string): Promise<void> {
  await page.getByLabel('seu nome').fill('Duda');
  await page.getByLabel('senha', { exact: true }).fill(password);
  await page.getByLabel('senha de novo').fill(password);
  await page.getByLabel('código do telefone').fill(code);
  await page.getByRole('button', { name: 'pronto, entrar' }).click();
}
