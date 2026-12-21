import { Module } from '@nestjs/common';
import { PostgresModule, RedisModule } from '@orkult/service-kit';
import { AccountsController } from './accounts.controller.js';
import { AccountService } from './lifecycle/account.service.js';
import { Departures } from './lifecycle/departures.js';
import { ExpiredRowsCleaner } from './lifecycle/expired-rows.cleaner.js';
import { Limits } from './limits/limits.js';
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
    SignUpService,
    LogInService,
    SessionsService,
    PasswordResetService,
    AccountService,
    Departures,
    StandingService,
    ExpiredRowsCleaner,
  ],
})
export class AccountsModule {}
