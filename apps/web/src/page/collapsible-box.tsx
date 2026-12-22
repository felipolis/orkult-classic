'use client';

import { Frame } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import styles from './collapsible-box.module.css';

type CollapsibleBoxProps = {
  title: string;
  /** After the title, in smaller letters: "(13)". */
  count?: number;
  /** At the right end of the title, such as the wrench and the trash of one's own app. */
  tools?: ReactNode;
  /** At the right of the line at the bottom, open or not. */
  footer: ReactNode;
  startsOpen?: boolean;
  /** Each time it opens, for what is only fetched then. */
  onOpen?: () => void;
  children: ReactNode;
};

/** A box of the profile with the "▼" that collapses it (ago/2008). Collapsing only hides. */
export function CollapsibleBox(props: CollapsibleBoxProps) {
  const { title, count, tools, footer, startsOpen = true, onOpen, children } = props;
  const t = useTranslations('Box');
  const [open, setOpen] = useState(startsOpen);

  function toggle(): void {
    if (!open) onOpen?.();
    setOpen(!open);
  }

  const heading = (
    <span className={styles.heading}>
      <button
        type="button"
        className={styles.toggle}
        onClick={toggle}
        aria-expanded={open}
        aria-label={t(open ? 'collapse' : 'expand', { title })}
      >
        {open ? '▼' : '►'}
      </button>
      <span className={styles.title}>{title}</span>
      {count !== undefined && <span className={styles.count}>({count})</span>}
      {tools && <span className={styles.tools}>{tools}</span>}
    </span>
  );

  return (
    <Frame title={heading} footer={<div className={styles.footer}>{footer}</div>}>
      <div hidden={!open}>{children}</div>
    </Frame>
  );
}
