import { resolve } from 'node:path';
import { defineConfig } from 'astro/config';
import { cardOwner } from './scripts/card-owner.ts';
import { openPictures } from './scripts/open-pictures.ts';

export default defineConfig({
  integrations: [cardOwner(resolve(import.meta.dirname, 'public'))],
  // Orkult reads the cards from this exact host, the only one it accepts without HTTPS.
  server: { host: '127.0.0.1', port: Number(process.env.SITE_PORT ?? 4703) },
  // Another port would be a site Orkult does not know: better to stop and say so.
  vite: { server: { strictPort: true }, plugins: [openPictures()] },
  // The cards name their views with ".html": /mimos/canvas.html is pages/mimos/canvas.astro.
  build: { format: 'preserve' },
  devToolbar: { enabled: false },
});
