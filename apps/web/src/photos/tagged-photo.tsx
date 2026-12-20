'use client';

import { ErrorText, SmallButton } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type PointerEvent, useRef, useState } from 'react';
import { type TagError, tagPhoto } from './actions.ts';
import styles from './tagged-photo.module.css';

type Area = { x: number; y: number; width: number; height: number };
type Tag = { personId: string; name: string; area: Area };

type TaggedPhotoProps = {
  photoId: string;
  large: string;
  width: number;
  height: number;
  alt: string;
  tags: Tag[];
  /** Whom the person signed in may tag: their friends. None when they may not tag here. */
  friends?: { id: string; name: string }[];
  /** The person signed in, who may also tag themselves. */
  self?: string;
};

/** Until a box is drawn, the middle of the photo: tagging works from the keyboard too. */
const MIDDLE: Area = { x: 0.35, y: 0.3, width: 0.3, height: 0.3 };
/** A box smaller than this, in shares of the photo, is a click, not a box. */
const SMALLEST = 0.03;

/** The large photo shows within a box of this many pixels a side, as on the photo pages of 2008. */
const SHOWN = 600;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const percent = (share: number) => `${(share * 100).toFixed(2)}%`;

/**
 * The large photo with the people tagged on it (jun/2008): hovering shows each one's box and
 * name. "adicionar marcação" lets a box be drawn around someone, then their name chosen.
 */
export function TaggedPhoto(props: TaggedPhotoProps) {
  const { photoId, large, width, height, alt, tags, friends, self } = props;
  const t = useTranslations('Photo');
  const router = useRouter();
  const frame = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number }>(undefined);
  const [tagging, setTagging] = useState(false);
  const [area, setArea] = useState<Area>(MIDDLE);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<TagError>();

  function pointAt(event: PointerEvent) {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return {
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    };
  }

  function draw(event: PointerEvent) {
    if (!start.current) return;
    const point = pointAt(event);
    const box = {
      x: Math.min(start.current.x, point.x),
      y: Math.min(start.current.y, point.y),
      width: Math.abs(point.x - start.current.x),
      height: Math.abs(point.y - start.current.y),
    };
    if (box.width >= SMALLEST && box.height >= SMALLEST) setArea(box);
  }

  async function save(form: FormData) {
    const personId = form.get('person');
    if (typeof personId !== 'string' || sending) return;
    setSending(true);
    const answer = await tagPhoto(photoId, personId, area);
    setSending(false);
    setError(answer.error);
    if (!answer.error) {
      setTagging(false);
      setArea(MIDDLE);
      router.refresh();
    }
  }

  return (
    <div className={styles.wrapper}>
      <div
        ref={frame}
        className={tagging ? `${styles.frame} ${styles.drawing}` : styles.frame}
        style={{
          aspectRatio: `${width} / ${height}`,
          maxWidth: Math.min(width, SHOWN, Math.round((SHOWN * width) / height)),
        }}
        onPointerDown={(event) => {
          if (!tagging) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = pointAt(event);
        }}
        onPointerMove={draw}
        onPointerUp={() => {
          start.current = undefined;
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: a signed address of our own bucket, already sized. */}
        <img src={large} alt={alt} width={width} height={height} draggable={false} />
        {!tagging &&
          tags.map((tag) => (
            <span
              key={tag.personId}
              className={styles.tag}
              style={{
                left: percent(tag.area.x),
                top: percent(tag.area.y),
                width: percent(tag.area.width),
                height: percent(tag.area.height),
              }}
            >
              <span className={styles.name}>{tag.name}</span>
            </span>
          ))}
        {tagging && (
          <span
            className={styles.newTag}
            style={{
              left: percent(area.x),
              top: percent(area.y),
              width: percent(area.width),
              height: percent(area.height),
            }}
          />
        )}
      </div>
      {friends &&
        (tagging ? (
          <form className={styles.picker} action={save}>
            <p className={styles.hint}>{t('drawHint')}</p>
            <label htmlFor="tag-person">{t('whoIsIt')}</label>
            <select id="tag-person" name="person" required defaultValue="">
              <option value="" disabled>
                {t('choose')}
              </option>
              {self && <option value={self}>{t('me')}</option>}
              {friends.map((friend) => (
                <option key={friend.id} value={friend.id}>
                  {friend.name}
                </option>
              ))}
            </select>
            <SmallButton aria-disabled={sending}>{t('tag')}</SmallButton>
            <SmallButton type="button" onClick={() => setTagging(false)}>
              {t('cancel')}
            </SmallButton>
            {error && <ErrorText>{t(`tagErrors.${error}`)}</ErrorText>}
          </form>
        ) : (
          <SmallButton type="button" onClick={() => setTagging(true)}>
            {t('addTag')}
          </SmallButton>
        ))}
    </div>
  );
}
