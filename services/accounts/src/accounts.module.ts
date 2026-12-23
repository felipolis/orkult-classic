import { Module } from '@nestjs/common';
import { Limits, PostgresModule, RedisModule } from '@orkult/service-kit';
import { AccountsController } from './accounts.controller.js';
import { ContactService } from './contact/contact.service.js';
import { AccountService } from './lifecycle/account.service.js';
import { Departures } from './lifecycle/departures.js';
import { ExpiredRowsCleaner } from './lifecycle/expired-rows.cleaner.js';
import { EmailLimits } from './limits/limits.js';
import { LogInService } from './log-in/log-in.service.js';
import { PasswordResetService } from './password/password-reset.service.js';
import { SessionsService } from './session/sessions.service.js';
import { SignUpService } from './sign-up/sign-up.service.js';
import { StandingService } from './standing/standing.service.js';

@Module({
  imports: [PostgresModule, RedisModule],
  controllers: [AccountsController],
  providers: [
    Limits,
    EmailLimits,
    SignUpService,
    LogInService,
    SessionsService,
    PasswordResetService,
    AccountService,
    Departures,
    StandingService,
    ContactService,
    ExpiredRowsCleaner,
  ],
})
export class AccountsModule {}
