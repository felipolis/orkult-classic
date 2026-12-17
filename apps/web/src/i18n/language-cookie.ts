import 'server-only';
import { cookies } from 'next/headers';

const LANGUAGE_COOKIE = 'language';
const ONE_YEAR_S = 60 * 60 * 24 * 365;

export async function chosenLanguage(): Promise<string | undefined> {
  return (await cookies()).get(LANGUAGE_COOKIE)?.value;
}

/** An unknown language does no harm: it is ignored when the cookie is read. */
export async function keepLanguage(language: string): Promise<void> {
  (await cookies()).set(LANGUAGE_COOKIE, language, {
    httpOnly: true,
    maxAge: ONE_YEAR_S,
    sameSite: 'lax',
  });
}
