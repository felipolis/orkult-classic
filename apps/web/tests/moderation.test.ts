import { spawnSync } from 'node:child_process';
import { expect, type Page, test } from '@playwright/test';
import { receivedBy } from './mailbox.ts';
import { befriend, logIn, newMember, PASSWORD, secondPerson } from './member.ts';

test.use({ locale: 'pt-BR' });

test('a report reaches the staff, who remove the account; only the reporter hears back', async ({
  page,
  browser,
}) => {
  const name = uniqueName();
  const ana = await newMember(page, name);
  const bia = await secondPerson(browser, 'Bia');
  const lia = await secondPerson(browser, 'Lia');
  grantStaff(lia.email);

  // Bia reports Ana's profile from the column of her page.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await bia.page.getByRole('link', { name: 'denunciar abuso' }).click();
  await bia.page.getByLabel('este perfil é falso').check();
  await bia.page.getByLabel('Detalhes (opcional):').fill('Não conheço ninguém com esse nome.');
  await bia.page.getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Obrigado. Sua denúncia foi enviada.')).toBeVisible();

  // Lia, of the staff, finds it in the queue, takes it and removes the account.
  await openCaseOf(lia.page, `${name} Example`);
  await expect(lia.page.getByText('Não conheço ninguém com esse nome.')).toBeVisible();
  await lia.page.getByRole('button', { name: 'pegar o caso' }).click();
  await lia.page.getByLabel('excluir a conta do autor').check();
  await lia.page.getByRole('button', { name: 'decidir' }).click();
  await expect(lia.page.getByText('Decidido:')).toBeVisible();

  // Bia is told by e-mail; nobody can see the profile any more; Ana learns it when she comes back.
  await receivedBy(bia.email, 1, 'sua denúncia foi analisada');
  await expect(async () => {
    expect((await bia.page.goto(`/profile?uid=${ana.uid}`))?.status()).toBe(404);
  }).toPass({ timeout: 20_000 });
  await page.goto('/home');
  await expect(page).toHaveURL('/');
  await logIn(page, ana.email);
  await expect(page.getByText('Seu perfil foi excluído.')).toBeVisible();

  // People outside the staff never see the panel: it is a page that does not exist.
  expect((await bia.page.goto('/painel'))?.status()).toBe(404);
});

test('someone leaves for good: the password is asked, and the account is gone everywhere', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  await page.goto('/settings');
  await page.getByRole('link', { name: 'excluir minha conta do orkult' }).click();
  await page.getByLabel('senha').fill('not the password');
  await page.getByRole('button', { name: 'excluir minha conta' }).click();
  await expect(page.getByText('Senha incorreta.')).toBeVisible();
  await page.getByLabel('senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'excluir minha conta' }).click();
  await expect(page.getByRole('heading', { name: 'conta excluída' })).toBeVisible();

  // Each service erases her on its own: her friend sees the profile go, and the list empty.
  await expect(async () => {
    expect((await bia.page.goto(`/profile?uid=${ana.uid}`))?.status()).toBe(404);
  }).toPass({ timeout: 20_000 });
  await expect(async () => {
    await bia.page.goto('/friends');
    await expect(bia.page.getByRole('link', { name: 'Ana Example' })).toHaveCount(0);
  }).toPass({ timeout: 20_000 });
  await logIn(page, ana.email);
  await expect(page.getByText('O e-mail e a senha não coincidem.')).toBeVisible();
});

test('a scrapbook closed to friends is closed to anyone else, who cannot write in it', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');

  await page.goto('/settings?tab=privacy');
  await page.getByLabel('quem vê meus recados').selectOption({ label: 'amigos' });
  await page
    .getByLabel('permitir que recados sejam escritos por')
    .selectOption({ label: 'amigos' });
  await page.getByRole('button', { name: 'salvar' }).click();

  await bia.page.goto(`/scraps?uid=${ana.uid}`);
  await expect(bia.page.getByText('Os recados de Ana não estão abertos para você.')).toBeVisible();
  await expect(bia.page.getByRole('button', { name: 'enviar recado' })).toHaveCount(0);
});

test('the safety center opens from the footer, signed out too', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Centro de segurança' }).click();
  await expect(page.getByRole('heading', { name: 'Centro de segurança', level: 1 })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'entidades que combatem crimes na Internet' }),
  ).toHaveAttribute('href', 'https://new.safernet.org.br/denuncie');
});

/** A first name no other run used, so the queue of the staff shows this person once. */
function uniqueName(): string {
  const letters = Date.now()
    .toString(26)
    .replace(/\d/g, (digit) => String.fromCharCode(97 + Number(digit)))
    .slice(-6);
  return `Ana${letters}`;
}

/** Only the command of Contas makes someone one of the staff, as for Lu in the sample people. */
function grantStaff(email: string): void {
  const run = spawnSync(
    process.execPath,
    ['--env-file=.env.development', 'dist/staff/grant-staff.js', email],
    { cwd: '../../services/accounts', encoding: 'utf8' },
  );
  if (run.status !== 0) throw new Error(`could not make ${email} staff: ${run.stderr}`);
}

/**
 * Goes through the open cases, page by page, to the one about this person. The report comes by
 * Kafka, so it may take a moment to be there.
 */
async function openCaseOf(staff: Page, author: string): Promise<void> {
  await expect(async () => {
    await staff.goto('/painel');
    for (;;) {
      const row = staff.getByRole('row').filter({ hasText: author });
      if (await row.count()) break;
      const more = staff.getByRole('link', { name: 'mais casos »' });
      if (!(await more.count())) throw new Error(`no case of ${author} yet`);
      await more.click();
    }
  }).toPass({ timeout: 20_000 });
  await staff.getByRole('row').filter({ hasText: author }).getByRole('link').first().click();
}
