import styles from './chat-dock.module.css';
import type { PresenceName } from './shapes.ts';

/** The little ball beside a name: green, orange, red or grey. */
export function PresenceDot({ presence }: { presence: PresenceName }) {
  return <span className={`${styles.dot} ${styles[presence]}`} aria-hidden />;
}
