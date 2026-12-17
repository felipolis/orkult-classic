import type { ComponentProps } from 'react';
import styles from './button.module.css';

/** Looks like a link, but changes something instead of opening a page. */
export function LinkButton(props: Omit<ComponentProps<'button'>, 'className'>) {
  return <button type="submit" {...props} className={styles.link} />;
}
