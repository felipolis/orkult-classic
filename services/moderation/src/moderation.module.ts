import { Module } from '@nestjs/common';
import { PostgresModule, RedisModule } from '@orkult/service-kit';
import { Audit } from './audit/audit.js';
import { CasesService } from './cases/cases.service.js';
import { Intake } from './cases/intake.js';
import { AccountsClient } from './clients/accounts.client.js';
import { AppsClient } from './clients/apps.client.js';
import { StaffClient } from './clients/staff.client.js';
import { DecisionsService } from './decisions/decisions.service.js';
import { EventsReader } from './events/events.reader.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { Retention } from './lifecycle/retention.js';
import { ModerationController } from './moderation.controller.js';

@Module({
  imports: [PostgresModule, RedisModule],
  controllers: [ModerationController],
  providers: [
    AccountsClient,
    AppsClient,
    StaffClient,
    Audit,
    Intake,
    CasesService,
    DecisionsService,
    ErasePerson,
    Retention,
    EventsReader,
  ],
})
export class ModerationModule {}
