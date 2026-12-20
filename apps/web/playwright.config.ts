import { defineConfig } from '@playwright/test';

/** The services, each started as "pnpm dev" starts it. */
const SERVICE_PORTS = {
  accounts: 4711,
  profiles: 4712,
  friends: 4713,
  scraps: 4714,
  media: 4715,
  communities: 4716,
  search: 4717,
  notifications: 4718,
  live: 4719,
  messages: 4720,
  chat: 4721,
};
/** Where the site finds the services it talks to. */
const ADDRESSES = {
  ACCOUNTS_ADDRESS: `127.0.0.1:${SERVICE_PORTS.accounts}`,
  PROFILES_ADDRESS: `127.0.0.1:${SERVICE_PORTS.profiles}`,
  FRIENDS_ADDRESS: `127.0.0.1:${SERVICE_PORTS.friends}`,
  SCRAPS_ADDRESS: `127.0.0.1:${SERVICE_PORTS.scraps}`,
  MEDIA_ADDRESS: `127.0.0.1:${SERVICE_PORTS.media}`,
  COMMUNITIES_ADDRESS: `127.0.0.1:${SERVICE_PORTS.communities}`,
  SEARCH_ADDRESS: `127.0.0.1:${SERVICE_PORTS.search}`,
  NOTIFICATIONS_ADDRESS: `127.0.0.1:${SERVICE_PORTS.notifications}`,
  MESSAGES_ADDRESS: `127.0.0.1:${SERVICE_PORTS.messages}`,
  CHAT_ADDRESS: `127.0.0.1:${SERVICE_PORTS.chat}`,
};
const SITE_URL = 'http://localhost:4700';
const UNREACHABLE_ADDRESS = '127.0.0.1:4799';

/** A second copy of the site, started with Contas out of reach. */
export const SITE_WITHOUT_ACCOUNTS = 'http://127.0.0.1:4702';
/** A third, with Busca out of reach; on localhost, so the session of the first goes along. */
export const SITE_WITHOUT_SEARCH = 'http://localhost:4703';

// The tests come in through Envoy, as a browser does. The pieces of
// infra are already up (pnpm test:e2e starts them); a running "pnpm dev" is reused.
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // Some tests sign up two people, profile and all, before they start.
  timeout: 60_000,
  reporter: 'list',
  use: {
    // Edge, which every Windows has, so there is nothing else to download.
    channel: 'msedge',
    baseURL: SITE_URL,
    viewport: { width: 1280, height: 800 },
  },
  webServer: [
    ...Object.entries(SERVICE_PORTS).map(([service, port]) => ({
      command: 'node --env-file=.env.development dist/main.js',
      cwd: `../../services/${service}`,
      port,
      reuseExistingServer: true,
    })),
    {
      command: 'pnpm start',
      env: { ...ADDRESSES, SITE_URL },
      port: 4701,
      reuseExistingServer: true,
    },
    {
      command: 'pnpm exec next start --hostname 127.0.0.1 --port 4702',
      env: { ...ADDRESSES, ACCOUNTS_ADDRESS: UNREACHABLE_ADDRESS, SITE_URL },
      port: 4702,
    },
    {
      command: 'pnpm exec next start --hostname 127.0.0.1 --port 4703',
      env: { ...ADDRESSES, SEARCH_ADDRESS: UNREACHABLE_ADDRESS, SITE_URL },
      port: 4703,
    },
  ],
});
