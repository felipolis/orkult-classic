import type { ReactNode } from 'react';
import { SmallLogo } from '../brand/small-logo.tsx';
import styles from './castro-page.module.css';

export type PageLink = { label: string; href: string };

type CastroPageProps = {
  menu: PageLink[];
  /** The right end of the blue bar, such as who is signed in. */
  menuEnd?: ReactNode;
  footer: PageLink[];
  /** What comes after the footer links, such as the language switch. */
  footerEnd: ReactNode;
  side: ReactNode;
  children: ReactNode;
};

/** A page in the castro layout: blue bar on top, narrow column on the left, content, footer. */
export function CastroPage({ menu, menuEnd, footer, footerEnd, side, children }: CastroPageProps) {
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
        </nav>
      </header>
      <div className={styles.columns}>
        <aside className={styles.side}>{side}</aside>
        <main className={styles.content}>{children}</main>
      </div>
      <footer className={styles.footerPlace}>
        <div className={styles.footer}>
          <SmallLogo />
          <Links links={footer} end={footerEnd} />
        </div>
      </footer>
    </div>
  );
}

function Links({ links, end }: { links: PageLink[]; end?: ReactNode }) {
  return (
    <ul className={styles.links}>
      {links.map(({ label, href }) => (
        <li key={href}>
          <a href={href}>{label}</a>
        </li>
      ))}
      {end && <li>{end}</li>}
    </ul>
  );
}
