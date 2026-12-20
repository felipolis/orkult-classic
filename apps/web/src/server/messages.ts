import 'server-only';
import { type MessagesServer, MessagesService } from '@orkult/contracts/messages';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Mensagens service: the private messages, in the inbox, the sent ones and the trash. */
export const messages = lazyService<MessagesServer>(
  MessagesService,
  () => readSettings().MESSAGES_ADDRESS,
);
