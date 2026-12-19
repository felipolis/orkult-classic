import 'server-only';
import { type ScrapsServer, ScrapsService } from '@orkult/contracts/scraps';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Recados service. */
export const scraps = lazyService<ScrapsServer>(ScrapsService, () => readSettings().SCRAPS_ADDRESS);
