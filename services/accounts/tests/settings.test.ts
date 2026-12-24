import { runService } from '@orkult/service-kit';
import { expect, test, vi } from 'vitest';
import { AccountsModule } from '../src/accounts.module.js';

test('refuses to start without knowing its address', async () => {
  vi.stubEnv('INTERNAL_TLS', 'off');
  vi.stubEnv('GRPC_ADDRESS', undefined);

  await expect(runService(AccountsModule)).rejects.toThrow(/GRPC_ADDRESS/);
});
