import { defineConfig } from '@playwright/test';

// What the tests themselves reach, when nobody says otherwise.
process.env.INTERNAL_TLS ??= 'off';
process.env.REDIS_URL ??= 'redis://127.0.0.1:4779';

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
  events: 4722,
  moderation: 4723,
  apps: 4724,
  staff: 4728,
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
  EVENTS_ADDRESS: `127.0.0.1:${SERVICE_PORTS.events}`,
  APPS_ADDRESS: `127.0.0.1:${SERVICE_PORTS.apps}`,
};
/** What every copy of the site is started with. No test event has a point, so no map is drawn. */
const SITE = {
  ...ADDRESSES,
  INTERNAL_TLS: 'off',
  SITE_URL: 'http://localhost:4700',
  MAP_TILES_URL: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
};
const UNREACHABLE_ADDRESS = '127.0.0.1:4799';

/** A second copy of the site, started with Contas out of reach. */
export const SITE_WITHOUT_ACCOUNTS = 'http://127.0.0.1:4704';
/** A third, with Busca out of reach; on localhost, so the session of the first goes along. */
export const SITE_WITHOUT_SEARCH = 'http://localhost:4706';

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
    baseURL: SITE.SITE_URL,
    viewport: { width: 1280, height: 800 },
  },
  webServer: [
    ...Object.entries(SERVICE_PORTS).map(([service, port]) => ({
      command: 'node --env-file=.env.development dist/main.js',
      cwd: `../services/${service}`,
      // The tests never ask Nominatim: events keep their address as text.
      env: { GEOCODING: 'off' },
      port,
      reuseExistingServer: true,
    })),
    {
      command: 'pnpm start',
      cwd: '../apps/web',
      env: { ...SITE, HTTP_ADDRESS: '127.0.0.1:4701' },
      port: 4701,
      reuseExistingServer: true,
    },
    // The panel of the staff, at admin.localhost:4700, with its own addresses.
    {
      command: 'node --env-file=.env.development .',
      cwd: '../apps/admin',
      env: { HTTP_ADDRESS: '127.0.0.1:4702' },
      port: 4702,
      reuseExistingServer: true,
    },
    {
      command: 'pnpm start',
      cwd: '../apps/web',
      env: { ...SITE, HTTP_ADDRESS: '127.0.0.1:4704', ACCOUNTS_ADDRESS: UNREACHABLE_ADDRESS },
      port: 4704,
    },
    {
      command: 'pnpm start',
      cwd: '../apps/web',
      env: { ...SITE, HTTP_ADDRESS: '127.0.0.1:4706', SEARCH_ADDRESS: UNREACHABLE_ADDRESS },
      port: 4706,
    },
    // The site of Marble Jar, with its apps, and the server of Xis ou Bola, as pnpm dev runs them.
    {
      command: 'pnpm dev',
      cwd: '../apps/marble-jar',
      port: 4703,
      reuseExistingServer: true,
    },
  ],
});
