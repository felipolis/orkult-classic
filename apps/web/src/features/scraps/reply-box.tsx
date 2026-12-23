'use client';

import { LinkButton } from '@orkult/ui';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import replyIcon from './icons/reply.png';
import { ScrapForm } from './scrap-form.tsx';
import styles from './scrap-item.module.css';

type ReplyBoxProps = { scrapId: string; authorId: string; authorFirstName: string };

/** "Responder": the answer goes to the scrapbook of whoever wrote, and joins the conversation. */
export function ReplyBox({ scrapId, authorId, authorFirstName }: ReplyBoxProps) {
  const t = useTranslations('Scraps');
  const [open, setOpen] = useState(false);
  return (
    <>
      <LinkButton type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Image className={styles.icon} src={replyIcon} width={16} height={16} alt="" />
        {t('reply')}
      </LinkButton>
      {open && (
        <div className={styles.replyForm}>
          <ScrapForm
            ownerId={authorId}
            ownerFirstName={authorFirstName}
            replyTo={scrapId}
            onCancel={() => setOpen(false)}
          />
        </div>
      )}
    </>
  );
}
