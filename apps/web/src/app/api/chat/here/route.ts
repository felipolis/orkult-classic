import { CHOICE_NAMES, PRESENCE_NAMES } from '../../../../chat/route.ts';
import type { HereAnswer } from '../../../../chat/shapes.ts';
import { chat } from '../../../../server/chat.ts';
import { readBody, siteRoute } from '../../../../server/site-route.ts';

/** A page is open: once a minute, with the seconds since the person last touched it. */
export async function POST(request: Request): Promise<Response> {
  return siteRoute(request, async (userId): Promise<HereAnswer> => {
    const { idleSeconds } = await readBody(request);
    const { choice, presence } = await chat().keepOnline({
      userId,
      idleSeconds: typeof idleSeconds === 'number' ? Math.max(0, Math.floor(idleSeconds)) : 0,
    });
    return { choice: CHOICE_NAMES[choice], presence: PRESENCE_NAMES[presence] };
  });
}
