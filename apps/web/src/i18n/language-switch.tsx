import { type Language, languages } from '@orkult/contracts/account-rules';
import { LinkButton } from '@orkult/ui';
import { useLocale } from 'next-intl';
import { changeLanguage } from './change-language.ts';
import styles from './language-switch.module.css';

/** Each label is written in the language it leads to. */
const labels: Record<Language, string> = {
  'pt-BR': 'orkult em português',
  en: 'orkult in English',
};

/** The footer links that show the same page in another language. */
export function LanguageSwitch() {
  const current = useLocale();

  return languages
    .filter((language) => language !== current)
    .map((language) => (
      <form key={language} className={styles.form} action={changeLanguage.bind(null, language)}>
        <LinkButton lang={language}>{labels[language]}</LinkButton>
      </form>
    ));
}
