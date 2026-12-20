import styles from './big-button.module.css';

type BigButtonProps = { href: string; small?: boolean; children: string };

/** The blue button that starts something new: "Criar novo álbum", "compartilhar álbum". */
export function BigButton({ href, small = false, children }: BigButtonProps) {
  return (
    <a className={small ? `${styles.button} ${styles.small}` : styles.button} href={href}>
      {children}
    </a>
  );
}
