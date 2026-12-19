import type { ComponentProps } from 'react';
import styles from './button.module.css';

/** Looks like the small button, but only opens a page, such as "gerenciar". */
export function SmallButtonLink(props: Omit<ComponentProps<'a'>, 'className'> & { href: string }) {
  return <a {...props} className={`${styles.small} ${styles.smallLink}`} />;
}
