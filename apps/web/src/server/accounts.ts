import 'server-only';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { connectTo } from '@orkult/contracts/calls';
import {
  type HealthServer,
  HealthService,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { readSettings } from './settings.ts';

const DEADLINE_MS = 5_000;

const connect = () => {
  const { ACCOUNTS_ADDRESS } = readSettings();
  return {
    accounts: connectTo<AccountsServer>(AccountsService, ACCOUNTS_ADDRESS, DEADLINE_MS).calls,
    health: connectTo<HealthServer>(HealthService, ACCOUNTS_ADDRESS, DEADLINE_MS).calls,
  };
};

let connection: ReturnType<typeof connect> | undefined;

/** The Contas service. The connection opens on the first use and is shared by everyone. */
export function accounts() {
  connection ??= connect();
  return connection.accounts;
}

/** Asks Contas whether it can work, which includes reaching its database. */
export async function isAccountsHealthy(): Promise<boolean> {
  connection ??= connect();
  try {
    const { status } = await connection.health.check({ service: '' });
    return status === Status.SERVING;
  } catch (error) {
    console.error(`Contas did not answer: ${error}`);
    return false;
  }
}
