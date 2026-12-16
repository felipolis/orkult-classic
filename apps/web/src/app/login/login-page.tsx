import { SmallLogo } from '@orkult/ui';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { Fragment, type ReactNode } from 'react';
import { LanguageSwitch } from '../../i18n/language-switch.tsx';
import { getAboutLinks, signUpLink } from '../../visitor/links.ts';
import styles from './login-page.module.css';
import logo from './logo.png';

const bold = (text: ReactNode) => <b>{text}</b>;

export async function LoginPage() {
  const t = await getTranslations();
  const aboutLinks = await getAboutLinks();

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
          <SignInForm />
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

async function SignInForm() {
  const t = await getTranslations('Login');

  return (
    <form className={styles.signIn} action="/login" method="post">
      <h2>
        {t('signInWith')}
        <span>{t.rich('account', { b: bold, logo: () => <SmallLogo /> })}</span>
      </h2>
      <div className={styles.fields}>
        <label htmlFor="email">{t('email')}</label>
        {/* biome-ignore lint/a11y/noAutofocus: the page of 2008 also started in this field */}
        <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
        <label htmlFor="password">{t('password')}</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <input id="remember" name="remember" type="checkbox" />
        <div>
          <label htmlFor="remember">{t('remember')}</label>
          <p>
            {t('publicComputers')} [
            <a href="/safety" aria-label={t('whyNot')}>
              ?
            </a>
            ]
          </p>
        </div>
        <button type="submit">{t('submit')}</button>
      </div>
      <a className={styles.forgot} href="/recover-password">
        {t('forgot')}
      </a>
    </form>
  );
}
