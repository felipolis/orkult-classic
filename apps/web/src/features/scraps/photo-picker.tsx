'use client';

import { PHOTO_TYPES, PHOTOS_PER_PAGE } from '@orkult/contracts/media-rules';
import { LinkButton, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { DialogBox } from '@/components/dialog-box.tsx';
import { type ScrapAlbumPage, scrapAlbumPage } from '@/features/photos/actions.ts';
import styles from './photo-picker.module.css';

type PhotoPickerProps = {
  onFile: (file: File) => void;
  /** One already sent in another scrap. */
  onPhoto: (photoId: string) => void;
  onCancel: () => void;
};

/**
 * The box of "adicionar foto" (Help 71991, 2008): a photo from the computer, or one of those
 * already sent in scraps, chosen with a click. The third way of 2008, the address of a photo on
 * another site, is left out: Orkult shows no picture from outside.
 */
export function PhotoPicker({ onFile, onPhoto, onCancel }: PhotoPickerProps) {
  const t = useTranslations('PhotoPicker');
  const fileInput = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const [album, setAlbum] = useState<ScrapAlbumPage | 'failed'>();

  useEffect(() => {
    let current = true;
    scrapAlbumPage(page).then(
      (found) => current && setAlbum(found),
      () => current && setAlbum('failed'),
    );
    return () => {
      current = false;
    };
  }, [page]);

  const last = album && album !== 'failed' ? Math.ceil(album.total / PHOTOS_PER_PAGE) : 1;
  return (
    <DialogBox title={t('title')} onCancel={onCancel}>
      <h3 className={styles.way}>{t('computer')}</h3>
      <SmallButton type="button" onClick={() => fileInput.current?.click()}>
        {t('browse')}
      </SmallButton>
      <input
        ref={fileInput}
        className={styles.file}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        aria-label={t('computer')}
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
        }}
      />
      <h3 className={styles.way}>{t('album')}</h3>
      <div className={styles.album} aria-live="polite">
        {!album && <p>{t('loading')}</p>}
        {album === 'failed' && <p>{t('failed')}</p>}
        {album && album !== 'failed' && album.photos.length === 0 && <p>{t('none')}</p>}
        {album && album !== 'failed' && album.photos.length > 0 && (
          <ul className={styles.photos}>
            {album.photos.map(({ id, thumb, name }) => (
              <li key={id}>
                <button type="button" onClick={() => onPhoto(id)}>
                  {/* biome-ignore lint/performance/noImgElement: a signed address of our own bucket, already sized. */}
                  <img src={thumb} alt={name || t('unnamed')} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.buttons}>
        {page > 1 && (
          <LinkButton type="button" onClick={() => setPage(page - 1)}>
            &lt; {t('previous')}
          </LinkButton>
        )}
        {page < last && (
          <LinkButton type="button" onClick={() => setPage(page + 1)}>
            {t('next')} &gt;
          </LinkButton>
        )}
        <SmallButton type="button" onClick={onCancel}>
          {t('cancel')}
        </SmallButton>
      </div>
    </DialogBox>
  );
}
