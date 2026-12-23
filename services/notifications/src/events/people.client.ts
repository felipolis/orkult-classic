import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { languages } from '@orkult/contracts/account-rules';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { connectTo } from '@orkult/contracts/calls';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import type { NewEmail, Sender } from '../emails/emails.repository.js';

const DEADLINE_MS = 2_000;

/** Asks Contas where someone gets e-mails, and Perfil what they are called. */
@Injectable()
export class PeopleClient implements OnApplicationShutdown {
  private readonly accounts;
  private readonly profiles;

  constructor() {
    const settings = readSettings({
      ACCOUNTS_ADDRESS: z.string().min(1),
      PROFILES_ADDRESS: z.string().min(1),
    });
    this.accounts = connectTo<AccountsServer>(
      AccountsService,
      settings.ACCOUNTS_ADDRESS,
      DEADLINE_MS,
    );
    this.profiles = connectTo<ProfilesServer>(
      ProfilesService,
      settings.PROFILES_ADDRESS,
      DEADLINE_MS,
    );
  }

  /** Undefined for someone who has left. */
  async mailbox(
    userId: string,
  ): Promise<Pick<NewEmail, 'recipient' | 'language' | 'userId'> | undefined> {
    const { account } = await this.accounts.calls.getAccount({ userId });
    const language = languages.find((each) => each === account?.language);
    if (!account || !language) return undefined;
    return { recipient: account.contactEmail, language, userId };
  }

  /** Undefined for someone without a profile, or who has left. */
  async sender(userId: string): Promise<Sender | undefined> {
    const { cards } = await this.profiles.calls.getCards({ userIds: [userId] });
    const card = cards[0];
    return card && { userId, name: `${card.firstName} ${card.lastName}` };
  }

  onApplicationShutdown(): void {
    this.accounts.close();
    this.profiles.close();
  }
}
