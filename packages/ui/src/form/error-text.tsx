import type { ReactNode } from 'react';
import styles from './form.module.css';

/** What went wrong with a form. Read aloud as soon as it appears. */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p className={styles.error} role="alert">
      {children}
    </p>
  );
}
