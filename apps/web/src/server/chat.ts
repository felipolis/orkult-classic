import 'server-only';
import { type ChatServer, ChatService } from '@orkult/contracts/chat';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Chat service: who is on line, the chat lists and the conversations. */
export const chat = lazyService<ChatServer>(ChatService, () => readSettings().CHAT_ADDRESS);
