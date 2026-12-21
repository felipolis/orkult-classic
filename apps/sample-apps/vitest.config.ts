import { defineConfig } from 'vitest/config';

// The tests run from the package, not from the site's root that Vite serves.
export default defineConfig({
  root: import.meta.dirname,
  test: { include: ['tests/**/*.test.ts'] },
});
