'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState, useTransition } from 'react';
import { CollapsibleBox } from '@/components/collapsible-box.tsx';
import { AppFrame } from './app-frame.tsx';
import { reopenApp } from './bridge-actions.ts';
import type { OpenedFrame } from './frame-types.ts';
import styles from './profile-app-box.module.css';

type ProfileAppBoxProps = {
  ownerId: string;
  appId: string;
  title: string;
  /** Opened already for the first boxes; the others open when they are first expanded. */
  opened?: OpenedFrame;
  /** The wrench and the trash, for the owner. */
  tools?: ReactNode;
  /** "denunciar abuso" and "ver o aplicativo inteiro »". */
  footer: ReactNode;
};

/** A box of an app on a profile (DG 0.8): open or collapsed, with its tools at the right. */
export function ProfileAppBox(props: ProfileAppBoxProps) {
  const { ownerId, appId, title, opened, tools, footer } = props;
  const t = useTranslations('ProfileApps');
  const [frame, setFrame] = useState(opened);
  const [failed, setFailed] = useState(false);
  const [, startOpening] = useTransition();

  function openFrame(): void {
    if (frame) return;
    startOpening(async () => {
      const got = await reopenApp(ownerId, appId, 'profile');
      if (got) setFrame(got);
      else setFailed(true);
    });
  }

  return (
    <CollapsibleBox
      title={title}
      tools={tools}
      footer={footer}
      startsOpen={opened !== undefined}
      onOpen={openFrame}
    >
      {frame ? (
        <AppFrame opened={frame} ownerId={ownerId} appId={appId} view="profile" title={title} />
      ) : (
        <p className={styles.waiting} role="status">
          {failed ? t('unavailable') : t('opening')}
        </p>
      )}
    </CollapsibleBox>
  );
}
