import { AccountsService } from '@orkult/contracts/accounts';
import { runService } from '@orkult/service-kit';
import { AccountsModule } from './accounts.module.js';

await runService(AccountsModule, [AccountsService]);
