import styles from './brand.module.css';

/** The flat logo, with no shine, used wherever it is small. */
export function SmallLogo() {
  return <span className={styles.smallLogo} role="img" aria-label="orkult" />;
}
