import { LineDenial } from '@orkult/contracts/chat';
import type { SendAnswer } from '../../../../chat/shapes.ts';
import { chat } from '../../../../server/chat.ts';
import { readBody, siteRoute } from '../../../../server/site-route.ts';

const DENIALS = new Map<LineDenial, 'empty' | 'tooLong' | 'notFriends'>([
  [LineDenial.LINE_DENIAL_EMPTY, 'empty'],
  [LineDenial.LINE_DENIAL_TOO_LONG, 'tooLong'],
  [LineDenial.LINE_DENIAL_NOT_FRIENDS, 'notFriends'],
]);

/** A line typed in a window, with the id the page gave it so a second try is the same line. */
export async function POST(request: Request): Promise<Response> {
  return siteRoute(request, async (senderId): Promise<SendAnswer> => {
    const { to, clientId, text } = await readBody(request);
    const { outcome } = await chat().sendLine({
      senderId,
      toId: String(to ?? ''),
      clientId: String(clientId ?? ''),
      text: String(text ?? ''),
    });
    switch (outcome?.$case) {
      case 'sent':
        return { sent: outcome.value };
      case 'waitSeconds':
        return { waitSeconds: outcome.value };
      case 'denial':
        return { denied: DENIALS.get(outcome.value) ?? 'notFriends' };
      default:
        throw new Error('Chat sent no outcome');
    }
  });
}
