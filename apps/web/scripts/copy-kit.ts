// Puts the kit of the apps where the site gives it to developers, as @orkult/app-sdk builds it:
// /kit/orkult.js, and /kit/orkult.d.ts for those who write TypeScript.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const built = dirname(fileURLToPath(import.meta.resolve('@orkult/app-sdk')));
const given = resolve(import.meta.dirname, '../public/kit');

mkdirSync(given, { recursive: true });
for (const file of ['orkult.js', 'orkult.d.ts']) copyFileSync(join(built, file), join(given, file));
