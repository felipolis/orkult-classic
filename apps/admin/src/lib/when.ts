import 'server-only';
import { TIME_ZONE_COOKIE } from '@orkult/contracts/account-rules';
import { cookies } from 'next/headers';

/** As the site does: the clock of the browser, or Brazil's until it says. */
const FIRST_GUESS = 'America/Sao_Paulo';

/** Writes a moment as "20/12/2026 22:31", on the clock of whoever looks. */
/** The clock of whoever looks. */
export async function timeZone(): Promise<string> {
  const told = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return told && formatIn(told) ? told : FIRST_GUESS;
}

export async function dateWriter(): Promise<(moment: Date | undefined) => string> {
  const format = formatIn(await timeZone());
  return (moment) => (moment && format ? format.format(moment) : '—');
}

function formatIn(timeZone: string): Intl.DateTimeFormat | undefined {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone });
  } catch {
    return undefined;
  }
}
