import { Module } from '@nestjs/common';
import { Limits, PostgresModule, RedisModule } from '@orkult/service-kit';
import { AccessService } from './access/access.service.js';
import { Sealed } from './codes/sealed.js';
import { Cleaner } from './lifecycle/cleaner.js';
import { LogInService } from './log-in/log-in.service.js';
import { MembersService } from './members/members.service.js';
import { RecordService } from './record/record.service.js';
import { SessionsService } from './sessions/sessions.service.js';
import { StaffController } from './staff.controller.js';

@Module({
  imports: [PostgresModule, RedisModule],
  controllers: [StaffController],
  providers: [
    Limits,
    Sealed,
    LogInService,
    SessionsService,
    AccessService,
    MembersService,
    RecordService,
    Cleaner,
  ],
})
export class StaffModule {}
