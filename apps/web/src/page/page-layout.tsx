import { CastroPage, Frame, LinkButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { logOut } from '../account/actions.ts';
import { LanguageSwitch } from '../i18n/language-switch.tsx';
import { signUpLink, useAboutLinks } from './links.ts';
import styles from './page-layout.module.css';

type PageLayoutProps = { title: ReactNode; signedInAs?: string; children: ReactNode };

/** What every castro page has around its text. Asks nothing to any service, so it never fails. */
export function PageLayout({ title, signedInAs, children }: PageLayoutProps) {
  const t = useTranslations('Links');
  const aboutLinks = useAboutLinks();
  const menu = signedInAs
    ? [{ label: t('home'), href: '/home' }]
    : [
        { label: t('home'), href: '/' },
        { label: t('join'), href: signUpLink },
      ];
  const account = signedInAs && (
    <form className={styles.signedIn} action={logOut}>
      <b>{signedInAs}</b>
      <LinkButton>{t('logOut')}</LinkButton>
    </form>
  );
  const side = (
    <Frame>
      <ul className={styles.side}>
        {aboutLinks.map(({ label, href }) => (
          <li key={href}>
            <a href={href}>{label}</a>
          </li>
        ))}
      </ul>
    </Frame>
  );

  return (
    <CastroPage
      menu={menu}
      menuEnd={account}
      footer={aboutLinks}
      footerEnd={<LanguageSwitch />}
      side={side}
    >
      <Frame title={title}>
        <div className={styles.text}>{children}</div>
      </Frame>
    </CastroPage>
  );
}
