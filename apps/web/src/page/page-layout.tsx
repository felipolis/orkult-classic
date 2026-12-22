import { CastroPage, Frame, LinkButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { logOut } from '../account/actions.ts';
import { ChatDock } from '../chat/chat-dock.tsx';
import { LanguageSwitch } from '../i18n/language-switch.tsx';
import { HeaderSearch } from '../search/header-search.tsx';
import { signUpLink, useAboutLinks, useFooterLinks } from './links.ts';
import styles from './page-layout.module.css';

type Tab = 'home' | 'profile' | 'scraps' | 'friends' | 'communities';
const TABS: Tab[] = ['home', 'profile', 'scraps', 'friends', 'communities'];

type PageLayoutProps = {
  signedInAs?: string;
  /** The entry of the blue bar this page is, in bold: only the five pages themselves. */
  tab?: Tab;
  /** The left column. Without one, the pages about Orkult. */
  side?: ReactNode;
  end?: ReactNode;
  children: ReactNode;
};

/**
 * What every castro page has around its content. Asks nothing to any service, so it never fails;
 * the chat bar of whoever is signed in asks by itself, from the browser.
 */
export function PageLayout({ signedInAs, tab, side, end, children }: PageLayoutProps) {
  const t = useTranslations('Links');
  const aboutLinks = useAboutLinks();
  const menu = signedInAs
    ? TABS.map((each) => ({ label: t(each), href: `/${each}`, current: each === tab }))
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
  const about = (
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
      search={signedInAs && <HeaderSearch />}
      footer={useFooterLinks()}
      footerEnd={[
        <LanguageSwitch key="language" />,
        <a key="help" href="/help">
          {t('help')}
        </a>,
      ]}
      side={side ?? about}
      end={end}
      dock={signedInAs && <ChatDock owner={signedInAs} />}
    >
      {children}
    </CastroPage>
  );
}

/** A page of text: one box with a title. */
export function TextFrame({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Frame title={title} heading="h1">
      <div className={styles.text}>{children}</div>
    </Frame>
  );
}
