import { readdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

const CARD = /^\/([a-z-]+)\/card\.xml$/;
/** An id of an Orkult account. */
const DEVELOPER = /^\d{1,20}$/;
/** What a published site needs; without them it is one for this computer alone. */
const PUBLISHED = ['ORKULT_DEVELOPER_ID', 'PUBLIC_ORKULT', 'PUBLIC_GAME_SERVER'] as const;

/**
 * Names, in each card, the Orkult account it belongs to: Orkult only takes a card from whom it
 * names. The published site is one account's, given in ORKULT_DEVELOPER_ID and written into the
 * cards when it is built. On a computer the site is everybody's, and the seed and the tests each
 * say whose the card is, in "?developer="; a card asked for without it names no one.
 */
export function cardOwner(publicDir: string): AstroIntegration {
  async function serve(request: IncomingMessage, response: ServerResponse, next: () => void) {
    const url = new URL(request.url ?? '/', 'http://site');
    const app = CARD.exec(url.pathname)?.[1];
    if (!app) return next();
    let card: string;
    try {
      card = await readFile(resolve(publicDir, app, 'card.xml'), 'utf8');
    } catch {
      return next();
    }
    const developer = url.searchParams.get('developer') ?? '';
    response.setHeader('content-type', 'application/xml; charset=utf-8');
    response.end(DEVELOPER.test(developer) ? ownedBy(card, developer) : card);
  }
  return {
    name: 'card-owner',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(serve);
      },
      'astro:build:done': async ({ dir, logger }) => {
        const missing = PUBLISHED.filter((name) => !process.env[name]);
        if (missing.length > 0) {
          logger.warn(`Not for the internet yet: set ${missing.join(', ')} (see README.md).`);
        }
        const developer = process.env.ORKULT_DEVELOPER_ID;
        if (developer) await nameOwner(fileURLToPath(dir), developer);
      },
    },
  };
}

/** Writes the owner into every card of the built site. */
export async function nameOwner(site: string, developer: string): Promise<void> {
  if (!DEVELOPER.test(developer)) {
    throw new Error(`ORKULT_DEVELOPER_ID is not the id of an Orkult account: ${developer}`);
  }
  const files = await readdir(site, { recursive: true });
  const cards = files.filter((file) => /[\\/]card\.xml$/.test(file));
  for (const file of cards) {
    const path = join(site, file);
    await writeFile(path, ownedBy(await readFile(path, 'utf8'), developer));
  }
}

function ownedBy(card: string, developer: string): string {
  const owner = `<Optional feature="orkult.developer"><Param name="id">${developer}</Param></Optional>`;
  return card.replace('</ModulePrefs>', `  ${owner}\n  </ModulePrefs>`);
}
