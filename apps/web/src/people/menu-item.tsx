import Image, { type StaticImageData } from 'next/image';
import type { ReactNode } from 'react';
import styles from './person-column.module.css';

type MenuItemProps = { icon?: StaticImageData; aux?: ReactNode; children: ReactNode };

/** A row of the left column, with its icon and, at the right end, a link such as "editar". */
export function MenuItem({ icon, aux, children }: MenuItemProps) {
  return (
    <li className={styles.item}>
      {icon ? (
        <Image src={icon} width={16} height={16} alt="" />
      ) : (
        <span className={styles.noIcon} />
      )}
      {children}
      {aux && <span className={styles.aux}>{aux}</span>}
    </li>
  );
}

/** Rows that go together, under a thin line, as the three groups of 2008. */
export function MenuGroup({ children }: { children: ReactNode }) {
  return <ul className={styles.group}>{children}</ul>;
}
