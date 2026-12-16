import 'server-only';
import { credentials, Metadata } from '@grpc/grpc-js';
import {
  HealthClient,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { readSettings } from './settings.ts';

const DEADLINE_MS = 2_000;

/** Without this limit, the site can take two minutes to notice that Contas is back. */
const MAX_RECONNECT_WAIT_MS = 2_000;

let health: HealthClient | undefined;

/** Asks Contas whether it can work, which includes reaching its database. */
export function isAccountsHealthy(): Promise<boolean> {
  health ??= new HealthClient(readSettings().ACCOUNTS_ADDRESS, credentials.createInsecure(), {
    'grpc.max_reconnect_backoff_ms': MAX_RECONNECT_WAIT_MS,
  });
  const client = health;

  return new Promise((resolve) => {
    client.check(
      { service: '' },
      new Metadata(),
      { deadline: Date.now() + DEADLINE_MS },
      (error, response) => {
        if (error) console.error(`Contas did not answer: ${error.message}`);
        resolve(response?.status === Status.SERVING);
      },
    );
  });
}
