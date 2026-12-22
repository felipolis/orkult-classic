import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ViteUserConfig } from 'astro';

type Plugin = Extract<NonNullable<ViteUserConfig['plugins']>[number], { name: string }>;

/**
 * Lets other sites show the pictures here, as any host does: Orkult's directory takes each app's
 * from this site. Astro's dev server refuses whatever another site asks for, to guard the source
 * code; a picture is none, so it goes in without saying who asked, before Astro looks.
 */
export function openPictures(): Plugin {
  return {
    name: 'open-pictures',
    enforce: 'post',
    // What is returned runs once every plugin has its handlers in, so this one can go first.
    configureServer: (server) => () => {
      server.middlewares.stack.unshift({
        route: '',
        handle: (request: IncomingMessage, _response: ServerResponse, next: () => void) => {
          if (request.headers['sec-fetch-dest'] === 'image') {
            delete request.headers['sec-fetch-site'];
          }
          next();
        },
      });
    },
  };
}
