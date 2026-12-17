import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { languages } from '@orkult/contracts/account-rules';
import { AccountEmailRequested, AccountEvent } from '@orkult/contracts/accounts-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { EmailsRepository, type NewEmail } from '../emails/emails.repository.js';

/** Listens to what Contas announces. */
@Injectable()
export class AccountsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(private readonly emails: EmailsRepository) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('notifications', [
      {
        topic: 'accounts.emails',
        decode: readEmail,
        handle: (email: NewEmail, id) => this.emails.add(id, email),
      },
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case === 'deleted') await this.emails.eraseOf(event.value.userId);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }
}

function readEmail(payload: Uint8Array): NewEmail {
  const { to, language, userId, expiresAt, email } = AccountEmailRequested.decode(payload);
  const known = languages.find((each) => each === language);
  if (!email || !known || !expiresAt) throw new Error('not an e-mail we know how to write');
  return {
    kind: email.$case,
    language: known,
    recipient: to,
    userId,
    token: 'token' in email.value ? email.value.token : undefined,
    expiresAt,
  };
}
