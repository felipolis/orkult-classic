import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const CARD = /^\/([a-z-]+)\/card\.xml$/;

/**
 * Serves each card naming, as its developer, the Orkult account in "?developer=": Orkult only
 * takes a card from whom it names. A real developer writes their own id in their card; on a
 * computer, this one site is everybody's, and the seed and the tests each say whose it is. A card
 * asked for without it names no one.
 */
export function cardOwner(publicDir: string): Plugin {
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
    const proof = /^\d{1,20}$/.test(developer)
      ? `  <Optional feature="orkult.developer"><Param name="id">${developer}</Param></Optional>\n  </ModulePrefs>`
      : '</ModulePrefs>';
    response.setHeader('content-type', 'application/xml; charset=utf-8');
    response.end(card.replace('</ModulePrefs>', proof));
  }
  return {
    name: 'card-owner',
    configureServer: (server) => {
      server.middlewares.use(serve);
    },
    configurePreviewServer: (server) => {
      server.middlewares.use(serve);
    },
  };
}
