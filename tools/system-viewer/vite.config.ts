import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Static app: `pnpm dev` for editing, `pnpm start` builds and serves the result on the same port.
export default defineConfig({
  root: 'web',
  plugins: [react(), tailwindcss()],
  // Three cacheable pieces: the app, React, and the flows (plain data with example
  // payloads, which grow with every flow). PixiJS loads on its own when the stage opens.
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The flows chunk is data only (~520 kB, ~140 kB gzipped); code chunks stay far below this.
    chunkSizeWarningLimit: 640,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'flows', test: /[\\/]model[\\/]flows[\\/]/ },
            { name: 'react', test: /[\\/]node_modules[\\/].*[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  server: { port: 4810, strictPort: true },
  preview: { port: 4810, strictPort: true },
});
