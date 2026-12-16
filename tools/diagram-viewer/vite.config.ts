import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `pnpm dev:web` proxies the API to `pnpm dev:server`; `pnpm start` serves the build from the Node server.
export default defineConfig({
  root: 'web',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    port: 4801,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4800' },
  },
});
