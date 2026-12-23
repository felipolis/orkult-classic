import { chatPeople } from '../../../../chat/route.ts';
import type { LinesAnswer } from '../../../../chat/shapes.ts';
import { chat } from '../../../../server/chat.ts';
import { siteRoute } from '../../../../server/site-route.ts';

/**
 * A conversation: the newest lines with the person they are with, those before a number when
 * going back, or those after one when the page catches up.
 */
export async function GET(request: Request): Promise<Response> {
  return siteRoute(request, async (userId): Promise<LinesAnswer> => {
    const asked = new URL(request.url).searchParams;
    const withId = asked.get('with') ?? '';
    const after = numberOf(asked.get('after'));
    if (after !== undefined) {
      const { lines, hasNewer } = await chat().linesAfter({ userId, withId, after });
      return { lines, more: hasNewer };
    }
    const before = numberOf(asked.get('before'));
    const [{ lines, hasOlder }, people] = await Promise.all([
      chat().listLines({ userId, withId, ...(before === undefined ? {} : { before }) }),
      before === undefined ? chatPeople([withId]) : undefined,
    ]);
    const person = people?.get(withId);
    return { lines, more: hasOlder, ...(person ? { person } : {}) };
  });
}

/** A number in the address; anything else is as if it were not there. */
function numberOf(value: string | null): number | undefined {
  if (value === null || !/^\d{1,15}$/.test(value)) return undefined;
  return Number(value);
}
