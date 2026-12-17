import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { LanguageSwitch } from '../../i18n/language-switch.tsx';
import { signUpLink, useAboutLinks } from '../../page/links.ts';
import { LoginForm } from './login-form.tsx';
import styles from './login-page.module.css';
import logo from './logo.png';

const bold = (text: ReactNode) => <b>{text}</b>;

export function LoginPage() {
  const t = useTranslations();
  const aboutLinks = useAboutLinks();

  return (
    <div className={styles.page}>
      <div className={styles.columns}>
        <main className={styles.welcome}>
          <h1 className={styles.logo}>
            <Image src={logo} alt="orkult" width={231} height={82} priority />
            <small>beta</small>
          </h1>
          <p>
            {t.rich('Login.connect', { b: bold })}
            <br />
            {t.rich('Login.discover', { b: bold })}
            <br />
            {t.rich('Login.share', { b: bold })}
          </p>
        </main>
        <div className={styles.boxes}>
          <LoginForm />
          <p className={styles.signUp}>
            {t('Login.notMember')}
            <br />
            <a href={signUpLink}>
              <b>{t('Login.joinNow')}</b>
            </a>
          </p>
        </div>
      </div>
      <footer className={styles.footer}>
        {t('Site.tribute')}
        {aboutLinks.map(({ label, href }) => (
          <Fragment key={href}>
            {' - '}
            <a href={href}>{label}</a>
          </Fragment>
        ))}
        {' - '}
        <LanguageSwitch />
      </footer>
    </div>
  );
}
