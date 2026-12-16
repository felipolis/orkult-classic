import catchUpChat from './catch-up-chat.ts';
import goOnline from './go-online.ts';
import sendChatMessage from './send-chat-message.ts';
import chatListJob from './chat-list-job.ts';
import reportChat from './report-chat.ts';

export const flows = [goOnline, sendChatMessage, catchUpChat, chatListJob, reportChat];
