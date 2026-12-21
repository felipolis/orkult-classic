import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { cardOwner } from './scripts/card-owner.ts';

/** Each app has its whole page and its box on a profile, as its card says. */
const APPS = ['quem-me-conhece', 'mimos', 'pipoca', 'xis-ou-bola'];
const VIEWS = ['canvas', 'profile'];
const port = Number(process.env.SITE_PORT ?? 4703);

export default defineConfig({
  // Each app at its own path, its pages beside its code: /mimos/canvas.html is src/mimos/canvas.html.
  // The cards and the pictures are in public.
  root: 'src',
  publicDir: '../public',
  plugins: [cardOwner(resolve(import.meta.dirname, 'public'))],
  envDir: import.meta.dirname,
  // Orkult reads the cards from this exact host, the only one it accepts without HTTPS.
  server: { host: '127.0.0.1', port, strictPort: true },
  preview: { host: '127.0.0.1', port, strictPort: true },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rolldownOptions: {
      input: Object.fromEntries(
        APPS.flatMap((app) =>
          VIEWS.map((view) => [
            `${app}/${view}`,
            resolve(import.meta.dirname, 'src', app, `${view}.html`),
          ]),
        ),
      ),
    },
  },
});
