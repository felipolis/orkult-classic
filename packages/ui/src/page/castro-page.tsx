import type { ReactElement, ReactNode } from 'react';
import { SmallLogo } from '../brand/small-logo.tsx';
import styles from './castro-page.module.css';

export type PageLink = {
  label: string;
  href: string;
  current?: boolean;
  /** With the keys the browser asks for, such as alt+shift, it opens the page. */
  accessKey?: string;
};

type CastroPageProps = {
  menu: PageLink[];
  /** The right end of the blue bar, such as who is signed in. */
  menuEnd?: ReactNode;
  /** After it, the box "pesquisa do orkut". */
  search?: ReactNode;
  footer: PageLink[];
  /** What comes after the footer links, such as the language switch, one entry each. */
  footerEnd: ReactElement[];
  /** The narrow column on the left. */
  side?: ReactNode;
  /** The column on the right, such as a box of friends. */
  end?: ReactNode;
  /** What stays at the foot of the window, such as the chat bar, after everything else. */
  dock?: ReactNode;
  children: ReactNode;
};

/**
 * A page in the castro layout: blue bar on top, a narrow column on the left, the content,
 * sometimes a column on the right, and the footer. A page to come in has only the content.
 */
export function CastroPage(props: CastroPageProps) {
  const { menu, menuEnd, search, footer, footerEnd, side, end, dock, children } = props;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <nav className={styles.bar}>
          <a className={styles.logo} href="/">
            <SmallLogo />
            <span className={styles.beta} aria-hidden="true">
              BETA
            </span>
          </a>
          <Links links={menu} />
          {menuEnd && <div className={styles.menuEnd}>{menuEnd}</div>}
          {search && <div className={styles.search}>{search}</div>}
        </nav>
      </header>
      <div className={styles.columns}>
        {side && <aside className={styles.side}>{side}</aside>}
        <main className={styles.content}>{children}</main>
        {end && <aside className={styles.end}>{end}</aside>}
      </div>
      <footer className={styles.footerPlace}>
        <div className={styles.footer}>
          <SmallLogo />
          <Links links={footer} end={footerEnd} />
        </div>
      </footer>
      {dock}
    </div>
  );
}

function Links({ links, end }: { links: PageLink[]; end?: ReactElement[] }) {
  return (
    <ul className={styles.links}>
      {links.map(({ label, href, current, accessKey }) => (
        <li key={href}>
          {/* biome-ignore lint/a11y/noAccessKey: the keys orkut itself gave these links in 2008. */}
          <a href={href} aria-current={current ? 'page' : undefined} accessKey={accessKey}>
            {label}
          </a>
        </li>
      ))}
      {end?.map((entry) => (
        <li key={entry.key}>{entry}</li>
      ))}
    </ul>
  );
}
