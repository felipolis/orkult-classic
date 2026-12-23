import changeContactEmail from './change-contact-email.ts';
import createAccount from './create-account.ts';
import deleteAccount from './delete-account.ts';
import logIn from './log-in.ts';
import recoverPassword from './recover-password.ts';

export const flows = [logIn, createAccount, recoverPassword, changeContactEmail, deleteAccount];
