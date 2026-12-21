import 'server-only';
import { type EventsServer, EventsService } from '@orkult/contracts/events';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Eventos service: events, their guests and the box "eventos" of the home. */
export const events = lazyService<EventsServer>(EventsService, () => readSettings().EVENTS_ADDRESS);
