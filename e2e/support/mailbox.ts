import { expect } from '@playwright/test';

const MAILPIT = 'http://localhost:4725/api/v1';

let people = 0;

/** An address nobody used before, in this run or in any other. */
export function newAddress(): string {
  people += 1;
  return `person-${Date.now()}-${process.pid}-${people}@example.com`;
}

/** Waits until this many e-mails have arrived, and gives back the ids of all of them. */
export async function receivedBy(address: string, count: number, subject = ''): Promise<string[]> {
  const query = encodeURIComponent(`to:"${address}" ${subject && `subject:"${subject}"`}`);
  let ids: string[] = [];
  await expect(async () => {
    const found = await (await fetch(`${MAILPIT}/search?query=${query}`)).json();
    ids = found.messages.map(({ ID }: { ID: string }) => ID);
    expect(ids.length).toBeGreaterThanOrEqual(count);
  }).toPass({ timeout: 20_000 });
  return ids;
}

/**
 * Waits for an e-mail with these words in the subject and gives its link back. A token may have
 * dots inside, never at its end, where a sentence ends.
 */
export async function linkReceivedBy(address: string, subject: string): Promise<string> {
  const [id] = await receivedBy(address, 1, subject);
  const { Text } = await (await fetch(`${MAILPIT}/message/${id}`)).json();
  const [link = ''] = Text.match(/http:\S+\?t=[\w.-]*[\w-]/) ?? [];
  return link;
}
