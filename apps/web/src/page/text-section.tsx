import type { ReactNode } from 'react';
import styles from './text-section.module.css';

/** A part of a page of text, under a heading of its own. */
export function TextSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** The yellow box at the top of a page of text, for what must not be missed. */
export function TextNotice({ children }: { children: ReactNode }) {
  return <div className={styles.notice}>{children}</div>;
}
