'use client';

import { LinkButton, SmallButton } from '@orkult/ui';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { FormattedHtml } from '../formatting/formatted-html.tsx';
import { deleteScraps, readConversation } from './actions.ts';
import styles from './conversation.module.css';
import { ScrapPhoto } from './scrap-photo.tsx';
import { ScrapTime } from './scrap-time.tsx';
import type { ScrapView } from './scrap-view.ts';

type ConversationProps = { rootId: string; viewerId: string };

/** "Exibir essa conversa": the scraps of both pages, oldest first, in a box over the page. */
export function ConversationButton({ rootId, viewerId }: ConversationProps) {
  const t = useTranslations('Conversation');
  const dialog = useRef<HTMLDialogElement>(null);
  const [scraps, setScraps] = useState<ScrapView[]>();
  const [failed, setFailed] = useState(false);
  const back = `${usePathname()}?${useSearchParams()}`;

  async function open() {
    dialog.current?.showModal();
    setFailed(false);
    try {
      setScraps(await readConversation(rootId));
    } catch {
      setFailed(true);
    }
  }

  const others = [...new Map((scraps ?? []).map(({ author }) => [author.userId, author])).values()];
  const other = others.find(({ userId }) => userId !== viewerId);
  const title = !scraps
    ? t('loading')
    : others.some(({ userId }) => userId === viewerId)
      ? t('mine', { name: other?.firstName ?? '' })
      : t('between', { first: others[0]?.firstName ?? '', second: others[1]?.firstName ?? '' });

  return (
    <>
      <LinkButton type="button" onClick={() => void open()}>
        {t('show')}
      </LinkButton>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${rootId}-title`}>
        <div className={styles.head}>
          <h2 id={`${rootId}-title`} className={styles.title}>
            {title}
          </h2>
          <form method="dialog">
            <LinkButton>{t('close')}</LinkButton>
          </form>
        </div>
        {failed && <p className={styles.problem}>{t('failed')}</p>}
        <ul className={styles.list}>
          {scraps?.map((scrap) => (
            <li key={scrap.id} className={styles.scrap}>
              <div>
                <a className={styles.name} href={`/profile?uid=${scrap.author.userId}`}>
                  {scrap.author.firstName} {scrap.author.lastName}
                </a>
                :
                <FormattedHtml html={scrap.html} />
                {scrap.photo && <ScrapPhoto photo={scrap.photo} />}
              </div>
              <div className={styles.side}>
                <ScrapTime sentAt={scrap.sentAt} />
                {scrap.deletable && (
                  <form
                    action={deleteScraps}
                    onSubmit={(event) => {
                      if (!window.confirm(t('confirmDelete'))) event.preventDefault();
                    }}
                  >
                    <input type="hidden" name="owner" value={scrap.ownerId} />
                    <input type="hidden" name="back" value={back} />
                    <SmallButton name="only" value={scrap.id}>
                      {t('delete')}
                    </SmallButton>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
