import impersonationReport from './impersonation-report.ts';
import reportAndRemove from './report-and-remove.ts';
import staffAccess from './staff-access.ts';
import suspendAccount from './suspend-account.ts';
import unsafePhoto from './unsafe-photo.ts';

export const flows = [reportAndRemove, unsafePhoto, suspendAccount, impersonationReport, staffAccess];
