import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Each file starts databases of its own: all at once, they take the whole memory of a computer.
  test: { testTimeout: 30_000, maxWorkers: 3 },
});
