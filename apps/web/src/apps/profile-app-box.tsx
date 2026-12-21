'use client';

import { Frame } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState, useTransition } from 'react';
import { AppFrame } from './app-frame.tsx';
import { reopenApp } from './bridge-actions.ts';
import type { OpenedFrame } from './frame-types.ts';
import styles from './profile-app-box.module.css';

type ProfileAppBoxProps = {
  ownerId: string;
  appId: string;
  title: string;
  /** The app on the whole page, from its name. */
  href: string;
  /** Opened already for the first boxes; the others open when they are first expanded. */
  opened?: OpenedFrame;
  /** The wrench and the menu, for the owner; "denunciar" for others. */
  tools?: ReactNode;
};

/** A box of an app on a profile (DG 0.8): open or collapsed, with its tools at the right. */
export function ProfileAppBox({ ownerId, appId, title, href, opened, tools }: ProfileAppBoxProps) {
  const t = useTranslations('ProfileApps');
  const [frame, setFrame] = useState(opened);
  const [open, setOpen] = useState(opened !== undefined);
  const [failed, setFailed] = useState(false);
  const [, startOpening] = useTransition();

  function toggle(): void {
    if (open || frame) {
      setOpen(!open);
      return;
    }
    setOpen(true);
    startOpening(async () => {
      const got = await reopenApp(ownerId, appId, 'profile');
      if (got) setFrame(got);
      else setFailed(true);
    });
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
      <a className={styles.title} href={href}>
        {title}
      </a>
      {tools && <span className={styles.tools}>{tools}</span>}
    </span>
  );

  return (
    <Frame title={heading}>
      {/* Collapsing only hides the app, so it keeps where it was when opened again. */}
      {frame && (
        <div hidden={!open}>
          <AppFrame opened={frame} ownerId={ownerId} appId={appId} view="profile" title={title} />
        </div>
      )}
      {open && !frame && (
        <p className={styles.waiting} role="status">
          {failed ? t('unavailable') : t('opening')}
        </p>
      )}
    </Frame>
  );
}
