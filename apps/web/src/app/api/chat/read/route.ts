import { chat } from '../../../../server/chat.ts';
import { readBody, siteRoute } from '../../../../server/site-route.ts';

/** The window showed the conversation up to this line. */
export async function POST(request: Request): Promise<Response> {
  return siteRoute(request, async (userId) => {
    const { with: withId, upTo } = await readBody(request);
    await chat().markRead({
      userId,
      withId: String(withId ?? ''),
      upTo: typeof upTo === 'number' && Number.isSafeInteger(upTo) && upTo >= 0 ? upTo : 0,
    });
    return {};
  });
}
