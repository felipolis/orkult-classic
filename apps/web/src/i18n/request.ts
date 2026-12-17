import { headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { chosenLanguage } from './language-cookie.ts';
import { pickLanguage } from './languages.ts';

/** Tells next-intl, on each request, the language and the texts to use. */
export default getRequestConfig(async () => {
  const locale = pickLanguage(await chosenLanguage(), (await headers()).get('accept-language'));
  const { default: messages } = await import(`../../messages/${locale}.json`);
  return { locale, messages };
});
