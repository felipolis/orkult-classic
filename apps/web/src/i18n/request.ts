import { headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { chosenLanguage } from './language-cookie.ts';
import { pickLanguage } from './languages.ts';
import { chosenTimeZone } from './time-zone.ts';

/** Tells next-intl, on each request, the language, the texts and the time zone to use. */
export default getRequestConfig(async () => {
  const locale = pickLanguage(await chosenLanguage(), (await headers()).get('accept-language'));
  const { default: messages } = await import(`../../messages/${locale}.json`);
  // The same moment on the server and in the browser, so "2 minutos atrás" is drawn alike.
  return { locale, messages, timeZone: await chosenTimeZone(), now: new Date() };
});
