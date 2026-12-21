import 'server-only';
import { TIME_ZONE_COOKIE } from '@orkult/contracts/account-rules';
import { cookies } from 'next/headers';

/** Until the browser tells: most of Orkut was in Brazil. */
const FIRST_GUESS = 'America/Sao_Paulo';

export async function chosenTimeZone(): Promise<string> {
  const told = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return told && isKnown(told) ? told : FIRST_GUESS;
}

/** Asks the clock itself: the list of names it gives leaves out some it knows, such as UTC. */
function isKnown(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}
