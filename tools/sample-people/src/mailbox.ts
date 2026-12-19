// Mailpit, where pnpm dev delivers every e-mail.
const MAILPIT = 'http://127.0.0.1:4725/api/v1';
const WAIT_MS = 30_000;
// The clock of the mail container may be a little behind this one.
const CLOCK_GAP_MS = 5_000;

type Found = { messages: { ID: string; Created: string }[] };

/** The token of the sign-up link sent to this address after the moment it was asked. */
export async function signUpLinkFor(address: string, after: Date): Promise<string> {
  const query = encodeURIComponent(`to:"${address}"`);
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    const found = (await (await fetch(`${MAILPIT}/search?query=${query}`)).json()) as Found;
    const newest = found.messages.find(
      (message) => new Date(message.Created).getTime() >= after.getTime() - CLOCK_GAP_MS,
    );
    if (newest) {
      const { Text } = (await (await fetch(`${MAILPIT}/message/${newest.ID}`)).json()) as {
        Text: string;
      };
      const [, token] = Text.match(/\/verify\?t=([\w-]+)/) ?? [];
      if (token) return token;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No sign-up e-mail reached ${address}`);
}
