import { defineConfig } from '@playwright/test';

const ACCOUNTS_ADDRESS = '127.0.0.1:4711';
const SITE_URL = 'http://localhost:4700';
const UNREACHABLE_ADDRESS = '127.0.0.1:4799';

/** A second copy of the site, started with Contas out of reach. */
export const SITE_WITHOUT_ACCOUNTS = 'http://127.0.0.1:4702';

// The tests come in through Envoy, as a browser does. The pieces of
// infra are already up (pnpm test:e2e starts them); a running "pnpm dev" is reused.
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  reporter: 'list',
  use: {
    // Edge, which every Windows has, so there is nothing else to download.
    channel: 'msedge',
    baseURL: SITE_URL,
    viewport: { width: 1280, height: 800 },
  },
  webServer: [
    {
      command: 'node --env-file=.env.development dist/main.js',
      cwd: '../../services/accounts',
      port: 4711,
      reuseExistingServer: true,
    },
    {
      command: 'node --env-file=.env.development dist/main.js',
      cwd: '../../services/notifications',
      port: 4718,
      reuseExistingServer: true,
    },
    {
      command: 'pnpm start',
      env: { ACCOUNTS_ADDRESS, SITE_URL },
      port: 4701,
      reuseExistingServer: true,
    },
    {
      command: 'pnpm exec next start --hostname 127.0.0.1 --port 4702',
      env: { ACCOUNTS_ADDRESS: UNREACHABLE_ADDRESS, SITE_URL },
      port: 4702,
    },
  ],
});
