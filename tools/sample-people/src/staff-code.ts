// Says what the phone of someone of the staff would show now, to come into the panel of this
// computer without a phone.
//   pnpm staff-code lu@example.com
import { phoneCode } from './staff.ts';

const email = process.argv[2]?.trim().toLowerCase();
const code = email ? await phoneCode(email) : undefined;
if (code) {
  console.log(code);
} else {
  console.error(
    email ? `${email} has no access to the panel yet` : 'Say whose: pnpm staff-code lu@example.com',
  );
  process.exitCode = 1;
}
