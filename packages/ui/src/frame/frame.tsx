import type { ReactNode } from 'react';
import styles from './frame.module.css';

type FrameProps = { title?: ReactNode; children: ReactNode };

/** The white rounded box that holds everything in castro. */
export function Frame({ title, children }: FrameProps) {
  return (
    <section className={styles.frame}>
      {title && <h1 className={styles.title}>{title}</h1>}
      <div className={title ? styles.bodyUnderTitle : styles.body}>{children}</div>
    </section>
  );
}
