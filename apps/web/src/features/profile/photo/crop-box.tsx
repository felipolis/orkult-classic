'use client';

import type { Crop } from '@orkult/contracts/profiles';
import { LinkButton, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type PointerEvent, useState } from 'react';
import { DialogBox } from '@/components/dialog-box.tsx';
import styles from './crop-box.module.css';

type Size = { width: number; height: number };

/** The photo is drawn no larger than this, whatever its size. */
const MOST = { width: 440, height: 360 };
/** The smallest selection, as drawn: the corners must still be reachable. */
const LEAST = 24;
const STEP = 5;
const CORNERS = ['nw', 'ne', 'sw', 'se'] as const;
type Corner = (typeof CORNERS)[number];

type CropBoxProps = {
  /** An address of the photo chosen, for this page alone. */
  source: string;
  onCrop: (part: Crop) => void;
  onUseOriginal: () => void;
  onCancel: () => void;
  /** The file is not a photo the browser can open. */
  onBroken: () => void;
};

/**
 * The box "cortar foto" (Help, March 2008): the selection is dragged over the photo, its corners
 * make it smaller or larger. The arrows do the same: alone they move it, with shift they resize.
 */
export function CropBox({ source, onCrop, onUseOriginal, onCancel, onBroken }: CropBoxProps) {
  const t = useTranslations('CropBox');
  const [photo, setPhoto] = useState<Size>();
  const [part, setPart] = useState<Crop>();
  const scale = photo && scaleOf(photo);
  const drawn =
    photo && scale !== undefined
      ? { width: photo.width * scale, height: photo.height * scale }
      : undefined;

  /** Follows the pointer from where it went down until it is released. */
  function follow(event: PointerEvent, change: (start: Crop, x: number, y: number) => Crop): void {
    if (!part) return;
    event.preventDefault();
    event.stopPropagation();
    const { clientX, clientY, currentTarget, pointerId } = event;
    const element = currentTarget as HTMLElement;
    element.setPointerCapture(pointerId);
    const onMove = (moved: globalThis.PointerEvent) =>
      setPart(change(part, moved.clientX - clientX, moved.clientY - clientY));
    element.addEventListener('pointermove', onMove);
    element.addEventListener('lostpointercapture', () =>
      element.removeEventListener('pointermove', onMove),
    );
  }

  const moved = (start: Crop, x: number, y: number): Crop => ({
    ...start,
    left: between(0, start.left + x, (drawn?.width ?? 0) - start.width),
    top: between(0, start.top + y, (drawn?.height ?? 0) - start.height),
  });

  function resized(corner: Corner, start: Crop, x: number, y: number): Crop {
    const [right, bottom] = [start.left + start.width, start.top + start.height];
    const left = corner.endsWith('w') ? between(0, start.left + x, right - LEAST) : start.left;
    const top = corner.startsWith('n') ? between(0, start.top + y, bottom - LEAST) : start.top;
    return {
      left,
      top,
      width: corner.endsWith('e')
        ? between(LEAST, start.width + x, (drawn?.width ?? 0) - left)
        : right - left,
      height: corner.startsWith('s')
        ? between(LEAST, start.height + y, (drawn?.height ?? 0) - top)
        : bottom - top,
    };
  }

  function byKeyboard(event: KeyboardEvent): void {
    const [x, y] = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    }[event.key] ?? [0, 0];
    if (!part || (!x && !y)) return;
    event.preventDefault();
    setPart(event.shiftKey ? resized('se', part, x ?? 0, y ?? 0) : moved(part, x ?? 0, y ?? 0));
  }

  /** What is selected, in pixels of the photo itself. */
  function crop(): void {
    if (!part || !photo || !scale) return;
    const [left, top] = [Math.floor(part.left / scale), Math.floor(part.top / scale)];
    onCrop({
      left,
      top,
      width: Math.max(1, Math.min(Math.round(part.width / scale), photo.width - left)),
      height: Math.max(1, Math.min(Math.round(part.height / scale), photo.height - top)),
    });
  }

  return (
    <DialogBox title={t('title')} onCancel={onCancel}>
      <p className={styles.note}>{t('note')}</p>
      <div className={styles.photo} style={drawn}>
        {/* biome-ignore lint/performance/noImgElement: a file of this computer, not of the site. */}
        <img
          src={source}
          alt=""
          draggable={false}
          onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => {
            setPhoto({ width, height });
            setPart(middleOf(width, height));
          }}
          onError={onBroken}
        />
        {part && (
          // biome-ignore lint/a11y/useSemanticElements: no element of HTML is a selection to drag.
          <div
            className={styles.selection}
            style={part}
            role="group"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrows move it.
            tabIndex={0}
            aria-label={t('selection')}
            onPointerDown={(event) => follow(event, moved)}
            onKeyDown={byKeyboard}
          >
            {CORNERS.map((corner) => (
              <span
                key={corner}
                className={`${styles.corner} ${styles[corner]}`}
                onPointerDown={(event) =>
                  follow(event, (start, x, y) => resized(corner, start, x, y))
                }
              />
            ))}
          </div>
        )}
      </div>
      <div className={styles.actions}>
        <SmallButton type="button" autoFocus aria-disabled={!part} onClick={crop}>
          {t('crop')}
        </SmallButton>
        <SmallButton type="button" onClick={onUseOriginal}>
          {t('useOriginal')}
        </SmallButton>
        <LinkButton type="button" onClick={onCancel}>
          {t('cancel')}
        </LinkButton>
      </div>
    </DialogBox>
  );
}

function between(least: number, value: number, most: number): number {
  return Math.max(least, Math.min(value, most));
}

/** How much smaller the photo is drawn. */
function scaleOf({ width, height }: Size): number {
  return Math.min(1, MOST.width / width, MOST.height / height);
}

/** The largest square in the middle, as the photo will be drawn: where the selection starts. */
function middleOf(width: number, height: number): Crop {
  const scale = scaleOf({ width, height });
  const side = Math.min(width, height) * scale;
  return {
    left: (width * scale - side) / 2,
    top: (height * scale - side) / 2,
    width: side,
    height: side,
  };
}
