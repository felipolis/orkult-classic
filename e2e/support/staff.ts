import { randomUUID } from 'node:crypto';
import type { Role } from '@orkult/contracts/staff';
import {
  phoneCode,
  removeStaff,
  type SampleStaff,
  STAFF_PASSWORD,
  staffMember,
} from '@orkult/sample-people/staff';
import { type Browser, expect, type Page } from '@playwright/test';

/** The staff's panel, which to the browser is another site. */
export const PANEL = 'http://admin.localhost:4700';

/** Does this with someone of the staff who is in the panel, and takes them out at the end. */
export async function asStaff(
  browser: Browser,
  role: Role,
  work: (panel: Page, who: SampleStaff) => Promise<void>,
): Promise<void> {
  const who = await staffMember(`staff-${randomUUID()}@example.com`, 'Lia Reis', role);
  const context = await browser.newContext({ baseURL: PANEL, locale: 'pt-BR' });
  try {
    const panel = await context.newPage();
    await panel.goto('/');
    await comeIn(panel, who.email, (await phoneCode(who.email)) ?? '');
    await expect(panel.getByRole('heading', { name: 'Casos abertos' })).toBeVisible();
    await work(panel, who);
  } finally {
    await context.close();
    await removeStaff(who);
  }
}

export async function comeIn(
  panel: Page,
  email: string,
  code: string,
  password = STAFF_PASSWORD,
): Promise<void> {
  await expect(panel).toHaveURL('/login');
  await panel.getByLabel('e-mail').fill(email);
  await panel.getByLabel('senha').fill(password);
  await panel.getByLabel('código do telefone').fill(code);
  await panel.getByRole('button', { name: 'entrar' }).click();
}

/**
 * Goes through the open cases, page by page, to the one about this person. The report comes by
 * Kafka, so it may take a moment to be there.
 */
export async function openCaseOf(panel: Page, author: string): Promise<void> {
  await expect(async () => {
    await panel.goto('/');
    for (;;) {
      const row = panel.getByRole('row').filter({ hasText: author });
      if (await row.count()) break;
      const more = panel.getByRole('link', { name: 'mais casos »' });
      if (!(await more.count())) throw new Error(`no case of ${author} yet`);
      await more.click();
    }
  }).toPass({ timeout: 20_000 });
  await panel.getByRole('row').filter({ hasText: author }).getByRole('link').first().click();
}
