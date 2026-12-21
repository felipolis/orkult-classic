import { EventsService } from '@orkult/contracts/events';
import { runService } from '@orkult/service-kit';
import { EventsModule } from './events.module.js';

await runService(EventsModule, [EventsService]);
