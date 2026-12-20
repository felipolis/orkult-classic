import { randomUUID } from 'node:crypto';
import { chat } from './services.ts';

/** A conversation of Alice and Grace, oldest line first, with the faces people typed in 2008. */
const conversation: { from: 'alice' | 'grace'; text: string }[] = [
  { from: 'grace', text: 'Alice! Are you coming to the book club on Thursday?' },
  { from: 'alice', text: 'Of course :) I finished Persuasion yesterday' },
  { from: 'grace', text: 'Already?! I am only on chapter 10 :(' },
  { from: 'alice', text: 'No spoilers, I promise ;)' },
  { from: 'grace', text: 'Haha thanks. I will bring the coffee 8)' },
];
/** Two lines for Alice that she has not seen yet: her chat window opens with them. */
const unseen: { from: string; text: string }[] = [
  { from: 'ben', text: 'Hey Alice, are the picnic photos up yet?' },
  { from: 'ben', text: 'The ones with the cake :D' },
];

/** Sent once: when Alice and Grace already talked, everything was sent before. */
export async function addChat(id: (key: string) => string): Promise<void> {
  const { lines } = await chat.listLines({ userId: id('alice'), withId: id('grace') });
  if (lines.length > 0) return;
  for (const { from, text } of conversation) {
    const to = from === 'alice' ? 'grace' : 'alice';
    await send(id(from), id(to), text);
  }
  // Alice saw what Grace wrote; Ben's lines wait for her.
  await chat.markRead({ userId: id('alice'), withId: id('grace'), upTo: conversation.length });
  for (const { from, text } of unseen) await send(id(from), id('alice'), text);
}

async function send(senderId: string, toId: string, text: string): Promise<void> {
  const { outcome } = await chat.sendLine({ senderId, toId, clientId: randomUUID(), text });
  if (outcome?.$case !== 'sent')
    throw new Error(`A chat line was not sent: ${JSON.stringify(outcome)}`);
}
