import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { startContainer } from '@orkult/test-kit';

const SMTP_PORT = 1025;
const HTTP_PORT = 8025;

export type ReceivedEmail = {
  MessageID: string;
  From: { Address: string };
  To: { Address: string }[];
  Subject: string;
  Text: string;
  HTML: string;
  Inline: { ContentID: string }[];
};

/** Mailpit, which only knows people at example.com, behind a door that can be closed. */
export async function startMailServer() {
  const mailpit = await startContainer('axllent/mailpit:v1.35.1', [SMTP_PORT, HTTP_PORT], {
    MP_SMTP_ALLOWED_RECIPIENTS: '@example\\.com$',
  });
  const inbox = `http://127.0.0.1:${mailpit.getMappedPort(HTTP_PORT)}/api/v1`;
  let refusal: string | undefined;
  let delayMs = 0;
  let otherServer: number | undefined;

  const door = createServer((visitor) => {
    visitor.on('error', () => {});
    if (refusal) {
      visitor.end(`${refusal}\r\n`);
      return;
    }
    if (delayMs) visitor.pause();
    setTimeout(() => visitor.resume(), delayMs);
    const mail = connect(otherServer ?? mailpit.getMappedPort(SMTP_PORT), '127.0.0.1');
    mail.on('error', () => visitor.destroy());
    visitor.pipe(mail).pipe(visitor);
  }).listen(0, '127.0.0.1');
  await once(door, 'listening');
  const { port } = door.address() as { port: number };

  return {
    url: `smtp://127.0.0.1:${port}`,

    /** From now on answers this, such as "421 try later", or accepts again. */
    refuseWith(answer: string | undefined) {
      refusal = answer;
    },

    /** Leads to another mail server, on this port, instead of Mailpit. */
    sendTo(port: number | undefined) {
      otherServer = port;
    },

    /** Makes each conversation start this much later. */
    slowDown(ms: number) {
      delayMs = ms;
    },

    async receivedBy(address: string): Promise<ReceivedEmail[]> {
      const query = encodeURIComponent(`to:"${address}"`);
      const search = await fetch(`${inbox}/search?query=${query}&limit=500`);
      const found = (await search.json()) as { messages: { ID: string }[] };
      return Promise.all(
        found.messages.map(async ({ ID }) => {
          const message = await fetch(`${inbox}/message/${ID}`);
          return (await message.json()) as ReceivedEmail;
        }),
      );
    },

    async stop() {
      door.close();
      await mailpit.stop();
    },
  };
}
