import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { connectTo } from '@orkult/contracts/calls';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import { Channels } from './channels.js';
import { createLiveServer } from './live-server.js';

const DEADLINE_MS = 1_000;

const settings = readSettings({
  HTTP_PORT: z.coerce.number().int().min(1).max(65_535),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  ACCOUNTS_ADDRESS: z.string().min(1),
});

const channels = new Channels(settings.REDIS_URL);
await channels.connect();

const accounts = connectTo<AccountsServer>(AccountsService, settings.ACCOUNTS_ADDRESS, DEADLINE_MS);
const server = createLiveServer(channels, async (token) => {
  const { account } = await accounts.calls.getSession({ token });
  return account?.userId;
});
server.listen(settings.HTTP_PORT, '127.0.0.1');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.closeAllConnections();
    server.close();
    accounts.close();
    channels.close();
  });
}
