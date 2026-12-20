import { CHOICE_OF, chatRoute, invalidRequest, readBody } from '../../../../chat/route.ts';
import { CHOICES } from '../../../../chat/shapes.ts';
import { chat } from '../../../../server/chat.ts';

/** "disponível", "ocupado" or "off-line", under the person's name. */
export async function POST(request: Request): Promise<Response> {
  return chatRoute(request, async (userId) => {
    const { choice } = await readBody(request);
    const name = CHOICES.find((each) => each === choice);
    if (!name) invalidRequest();
    await chat().choosePresence({ userId, choice: CHOICE_OF[name] });
    return {};
  });
}
