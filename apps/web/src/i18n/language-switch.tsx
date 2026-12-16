import { cookies } from 'next/headers';
import { getLocale } from 'next-intl/server';
import styles from './language-switch.module.css';
import { LANGUAGE_COOKIE, type Language, languages } from './languages.ts';

const ONE_YEAR_S = 60 * 60 * 24 * 365;

/** Each label is written in the language it leads to. */
const labels: Record<Language, string> = {
  'pt-BR': 'orkult em português',
  en: 'orkult in English',
};

/** The footer links that show the same page in another language. */
export async function LanguageSwitch() {
  const current = await getLocale();

  return languages
    .filter((language) => language !== current)
    .map((language) => (
      <form key={language} className={styles.form} action={changeLanguage.bind(null, language)}>
        <button className={styles.link} type="submit" lang={language}>
          {labels[language]}
        </button>
      </form>
    ));
}

async function changeLanguage(language: Language): Promise<void> {
  'use server';
  // Anyone can call this with any value; an unknown one is ignored when it is read.
  (await cookies()).set(LANGUAGE_COOKIE, language, {
    httpOnly: true,
    maxAge: ONE_YEAR_S,
    sameSite: 'lax',
  });
}
