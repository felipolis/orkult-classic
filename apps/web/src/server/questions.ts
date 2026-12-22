import 'server-only';
import { type QuestionsServer, QuestionsService } from '@orkult/contracts/questions';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** "Pergunte aos amigos", served by Recados beside the testimonials. */
export const questions = lazyService<QuestionsServer>(
  QuestionsService,
  () => readSettings().SCRAPS_ADDRESS,
);
