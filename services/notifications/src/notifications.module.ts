import { Module } from '@nestjs/common';
import { PostgresModule } from '@orkult/service-kit';
import { EmailsRepository } from './emails/emails.repository.js';
import { Mailer } from './emails/mailer.js';
import { OldEmailsCleaner } from './emails/old-emails.cleaner.js';
import { EventsReader } from './events/events.reader.js';
import { PeopleClient } from './events/people.client.js';

@Module({
  imports: [PostgresModule],
  providers: [EmailsRepository, Mailer, OldEmailsCleaner, EventsReader, PeopleClient],
})
export class NotificationsModule {}
