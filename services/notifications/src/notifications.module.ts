import { Module } from '@nestjs/common';
import { PostgresModule } from '@orkult/service-kit';
import { EmailsRepository } from './emails/emails.repository.js';
import { Mailer } from './emails/mailer.js';
import { OldEmailsCleaner } from './emails/old-emails.cleaner.js';
import { AccountsReader } from './events/accounts.reader.js';

@Module({
  imports: [PostgresModule],
  providers: [EmailsRepository, Mailer, OldEmailsCleaner, AccountsReader],
})
export class NotificationsModule {}
