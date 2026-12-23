import type { Account } from '@orkult/contracts/accounts';
import { CastroPage, Frame, LinkButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, Suspense } from 'react';
import { logOut } from '@/features/account/actions.ts';
import { ChatDock } from '@/features/chat/chat-dock.tsx';
import { ScrapAlert } from '@/features/scraps/scrap-alert.tsx';
import { HeaderSearch } from '@/features/search/header-search.tsx';
import { LanguageSwitch } from '@/i18n/language-switch.tsx';
import { signUpLink, useAboutLinks, useFooterLinks } from '@/lib/links.ts';
import styles from './page-layout.module.css';

type Tab = 'home' | 'profile' | 'scraps' | 'friends' | 'communities';
const TABS: Tab[] = ['home', 'profile', 'scraps', 'friends', 'communities'];
/** The letters of July 2008: "b" for friends, as they were told; "l" signs out. */
const ACCESS_KEYS: Record<Tab, string> = {
  home: 'h',
  profile: 'p',
  scraps: 's',
  friends: 'b',
  communities: 'c',
};

type PageLayoutProps = {
  signedInAs?: Pick<Account, 'userId' | 'email'>;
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
    ? TABS.map((each) => ({
        label: t(each),
        href: `/${each}`,
        current: each === tab,
        accessKey: ACCESS_KEYS[each],
      }))
    : [
        { label: t('home'), href: '/' },
        { label: t('join'), href: signUpLink },
      ];
  const account = signedInAs && (
    <form className={styles.signedIn} action={logOut}>
      <b>{signedInAs.email}</b>
      <LinkButton accessKey="l">{t('logOut')}</LinkButton>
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
      dock={
        signedInAs && (
          <ChatDock owner={signedInAs.userId}>
            <Suspense>
              <ScrapAlert userId={signedInAs.userId} />
            </Suspense>
          </ChatDock>
        )
      }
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
