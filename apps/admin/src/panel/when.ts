import 'server-only';
import { TIME_ZONE_COOKIE } from '@orkult/contracts/account-rules';
import { cookies } from 'next/headers';

/** As the site does: the clock of the browser, or Brazil's until it says. */
const FIRST_GUESS = 'America/Sao_Paulo';

/** Writes a moment as "20/12/2026 22:31", on the clock of whoever looks. */
export async function dateWriter(): Promise<(moment: Date | undefined) => string> {
  const told = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  const format = formatIn(told) ?? formatIn(FIRST_GUESS);
  return (moment) => (moment && format ? format.format(moment) : '—');
}

function formatIn(timeZone: string | undefined): Intl.DateTimeFormat | undefined {
  if (!timeZone) return undefined;
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone });
  } catch {
    return undefined;
  }
}
