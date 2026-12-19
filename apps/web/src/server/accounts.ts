import 'server-only';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import {
  type HealthServer,
  HealthService,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

const address = () => readSettings().ACCOUNTS_ADDRESS;

/** The Contas service. */
export const accounts = lazyService<AccountsServer>(AccountsService, address);
const health = lazyService<HealthServer>(HealthService, address);

/** Asks Contas whether it can work, which includes reaching its database. */
export async function isAccountsHealthy(): Promise<boolean> {
  try {
    const { status } = await health().check({ service: '' });
    return status === Status.SERVING;
  } catch (error) {
    console.error(`Contas did not answer: ${error}`);
    return false;
  }
}
