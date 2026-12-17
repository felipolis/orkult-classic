import type { ComponentProps } from 'react';
import styles from './button.module.css';

/** The white and grey button at the end of every castro form. */
export function SmallButton(props: Omit<ComponentProps<'button'>, 'className'>) {
  return <button type="submit" {...props} className={styles.small} />;
}
