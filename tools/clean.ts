/**
 * Frees the disk of everything Orkult generates, downloads or keeps on this computer: builds,
 * installed dependencies, test results, the Docker images and their build cache, and the local
 * data, with every account in it. Turns Docker's part of Orkult off first.
 *
 *   pnpm clean:all
 *
 * The script is not called `clean` because `pnpm ci` runs a script of that name before it
 * installs, and installing the dependencies must never delete the accounts.
 *
 * Only what is listed here is deleted. The certificates of this computer stay, and so do the
 * cache of pnpm, which every project uses, and the images that containers of others need.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Folders that are generated wherever in the repository they appear. */
const GENERATED = new Set([
  'node_modules',
  'dist',
  '.next',
  '.turbo',
  '.astro',
  'test-results',
  'playwright-report',
]);

/** Folders with a name that says nothing by itself. */
const ALSO_OURS = [
  'packages/contracts/src/generated',
  'apps/web/public/kit',
  // The games of Xis ou Bola: they are between accounts that are deleted too.
  'apps/marble-jar/src/data',
];

function generatedIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== '.git')
    .flatMap((entry) => {
      const path = join(folder, entry.name);
      return GENERATED.has(entry.name) ? [path] : generatedIn(path);
    });
}

/**
 * Deletes a folder, whole or not at all: Windows refuses to rename one with a file in use, so a
 * server left on never loses half of what it runs from.
 */
function remove(folder: string): void {
  const doomed = `${folder}.deleting`;
  // Left behind when an earlier run was interrupted.
  rmSync(doomed, { recursive: true, force: true });
  if (existsSync(folder)) {
    renameSync(folder, doomed);
    rmSync(doomed, { recursive: true });
    console.log(`Apagado: ${folder}`);
  }
}

/** Everything of Orkult inside Docker. Compose skips an image that another project's container needs. */
function cleanDocker(): void {
  execFileSync(
    'docker',
    [
      'compose',
      '-f',
      join(ROOT, 'infra/local/compose.yaml'),
      'down',
      '--volumes',
      '--rmi',
      'all',
      '--remove-orphans',
    ],
    { stdio: 'inherit' },
  );
  // Docker describes each piece of its build cache with the command behind it, and what is built
  // from Orkult names its folder or its packages there.
  execFileSync(
    'docker',
    ['buildx', 'prune', '--all', '--force', '--filter', 'description~=orkult'],
    { stdio: 'inherit' },
  );
}

const failures: string[] = [];

function attempt(what: string, clean: () => void): void {
  try {
    clean();
  } catch (error) {
    failures.push(`${what}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

attempt('Docker', cleanDocker);
for (const folder of [...generatedIn(ROOT), ...ALSO_OURS.map((path) => join(ROOT, path))]) {
  attempt(folder, () => remove(folder));
}

if (failures.length > 0) {
  console.error(`\nNão deu para limpar:\n${failures.map((failure) => `  ${failure}`).join('\n')}`);
  console.error('Abra o Docker, feche o editor e o `pnpm dev`, e rode de novo.');
  process.exitCode = 1;
} else {
  console.log('\nTudo limpo. Para voltar: `pnpm install` e `pnpm dev`.');
}
