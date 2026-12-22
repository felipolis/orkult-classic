import { StaffService } from '@orkult/contracts/staff';
import { runService } from '@orkult/service-kit';
import { StaffModule } from './staff.module.js';

await runService(StaffModule, [StaffService]);
