'use client';

import { ErrorText } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { placePhoto } from '../actions.ts';
import styles from './reorder-photos.module.css';

type Item = { id: string; name: string; thumb: ReactNode };

/**
 * The photos of an album, dragged to their places; the arrows do the same without a mouse. Each
 * move is kept as it is made. One that fails puts the photos back as the album has them.
 */
export function ReorderPhotos({ photos }: { photos: Item[] }) {
  const t = useTranslations('Reorder');
  const router = useRouter();
  const [order, setOrder] = useState(photos.map(({ id }) => id));
  const [dragged, setDragged] = useState<string>();
  const [over, setOver] = useState<string>();
  const [failed, setFailed] = useState(false);
  const byId = new Map(photos.map((photo) => [photo.id, photo]));

  async function move(id: string, to: number): Promise<void> {
    if (to < 0 || to >= order.length || order[to] === id) return;
    setOrder(order.filter((each) => each !== id).toSpliced(to, 0, id));
    setFailed(false);
    try {
      await placePhoto(id, to + 1);
    } catch {
      setOrder(order);
      setFailed(true);
      router.refresh();
    }
  }

  return (
    <>
      {failed && <ErrorText>{t('failed')}</ErrorText>}
      <ol className={styles.photos}>
        {order.map((id, index) => {
          const photo = byId.get(id);
          if (!photo) return null;
          return (
            <li
              key={id}
              className={[
                styles.photo,
                id === dragged && styles.dragged,
                id === over && styles.over,
              ]
                .filter(Boolean)
                .join(' ')}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                setDragged(id);
              }}
              onDragOver={(event) => {
                if (!dragged) return;
                event.preventDefault();
                setOver(id);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged) void move(dragged, index);
              }}
              onDragEnd={() => {
                setDragged(undefined);
                setOver(undefined);
              }}
            >
              {photo.thumb}
              <span className={styles.arrows}>
                <button
                  type="button"
                  aria-label={t('earlier', { name: photo.name, position: index + 1 })}
                  aria-disabled={index === 0}
                  onClick={() => move(id, index - 1)}
                >
                  ◄
                </button>
                {index + 1}
                <button
                  type="button"
                  aria-label={t('later', { name: photo.name, position: index + 1 })}
                  aria-disabled={index === order.length - 1}
                  onClick={() => move(id, index + 1)}
                >
                  ►
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
