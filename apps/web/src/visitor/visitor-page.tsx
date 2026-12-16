import { CastroPage, Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LanguageSwitch } from '../i18n/language-switch.tsx';
import { getAboutLinks, signUpLink } from './links.ts';
import styles from './visitor-page.module.css';

type VisitorPageProps = { title: ReactNode; children: ReactNode };

/** A castro page for someone who has not signed in. */
export async function VisitorPage({ title, children }: VisitorPageProps) {
  const t = await getTranslations('Links');
  const aboutLinks = await getAboutLinks();
  const menu = [
    { label: t('home'), href: '/' },
    { label: t('join'), href: signUpLink },
  ];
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
    <CastroPage menu={menu} footer={aboutLinks} footerEnd={<LanguageSwitch />} side={side}>
      <Frame title={title}>
        <div className={styles.text}>{children}</div>
      </Frame>
    </CastroPage>
  );
}
