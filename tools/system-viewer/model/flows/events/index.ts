import cancelEvent from './cancel-event.ts';
import createEvent from './create-event.ts';
import inviteAndAnswer from './invite-and-answer.ts';
import privateEvent from './private-event.ts';
import selfInvite from './self-invite.ts';

export const flows = [createEvent, inviteAndAnswer, selfInvite, privateEvent, cancelEvent];
