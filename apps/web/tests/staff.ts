import { spawnSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';

/** Only the command of Contas makes someone one of the staff, as for Lu in the sample people. */
export function grantStaff(email: string): void {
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
export async function openCaseOf(staff: Page, author: string): Promise<void> {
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
