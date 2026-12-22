import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { nameOwner } from '../scripts/card-owner.ts';

const APPS = ['mimos', 'pipoca', 'quem-me-conhece', 'xis-ou-bola'];

test('every published card names the account that owns the apps, and only an account', async () => {
  const site = await mkdtemp(join(tmpdir(), 'marble-jar-'));
  try {
    await cp(resolve(import.meta.dirname, '../public'), site, { recursive: true });
    await expect(nameOwner(site, 'marble-jar')).rejects.toThrow('ORKULT_DEVELOPER_ID');
    await nameOwner(site, '1390533383805600519');
    for (const app of APPS) {
      const card = await readFile(join(site, app, 'card.xml'), 'utf8');
      expect(card).toMatch(
        /<Optional feature="orkult\.developer"><Param name="id">1390533383805600519<\/Param><\/Optional>\s+<\/ModulePrefs>/,
      );
    }
  } finally {
    await rm(site, { recursive: true });
  }
});
