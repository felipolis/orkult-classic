import { ModerationService } from '@orkult/contracts/moderation';
import { runService } from '@orkult/service-kit';
import { ModerationModule } from './moderation.module.js';

await runService(ModerationModule, [ModerationService]);
