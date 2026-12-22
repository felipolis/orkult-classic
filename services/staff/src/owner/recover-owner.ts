import { RecordStep } from '@orkult/contracts/staff';
import { currentOwner, printAccess } from './owner.js';

/**
 * Gives a new access to an owner who lost the password or the phone. The old one stops at once.
 *
 *   pnpm --filter @orkult/staff recover-owner
 */
await printAccess(RecordStep.RECORD_STEP_RECOVERED_OWNER, currentOwner);
