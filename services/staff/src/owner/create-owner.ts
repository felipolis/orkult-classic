import { RecordStep } from '@orkult/contracts/staff';
import { z } from 'zod';
import { newOwner, printAccess } from './owner.js';

/**
 * Makes the owner of the panel, once. Everybody else is invited from the panel.
 *
 *   pnpm --filter @orkult/staff create-owner someone@example.com
 */
const email = z.email().safeParse(process.argv[2]?.trim().toLowerCase());
if (email.success) {
  await printAccess(RecordStep.RECORD_STEP_CREATED_OWNER, (transaction) =>
    newOwner(transaction, email.data),
  );
} else {
  console.error('Say the e-mail of the owner: create-owner someone@example.com');
  process.exitCode = 1;
}
