import styles from './brand.module.css';

/** The word "orkult" in the middle of a text: always lowercase, bold and magenta. */
export function OrkultName() {
  return <span className={styles.name}>orkult</span>;
}
