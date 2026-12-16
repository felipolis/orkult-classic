import sendMessage from './send-message.ts';
import trashMessage from './trash-message.ts';
import sendToGroup from './send-to-group.ts';
import communityMessage from './community-message.ts';

export const flows = [sendMessage, trashMessage, sendToGroup, communityMessage];
