'use client';

import { ErrorText } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { type DragEvent, type PointerEvent, useState } from 'react';
import type { ProfileBox } from '@/features/apps/frame/profile-apps.tsx';
import { arrangeBoxes } from './actions.ts';
import styles from './profile-boxes.module.css';

/**
 * The boxes under one's own profile, dragged by their titles into another order (June 2008) and
 * kept as they are dropped. Tab stops at two arrows on each box that do the same without a mouse.
 */
export function ProfileBoxes({ boxes }: { boxes: ProfileBox[] }) {
  const t = useTranslations('ProfileBoxes');
  const [order, setOrder] = useState(boxes.map(({ name }) => name));
  /** The box whose title is held down: only then can it be dragged, so its text can be selected. */
  const [held, setHeld] = useState<string>();
  const [dragged, setDragged] = useState<string>();
  /** Where it would fall: before this box, or after the last. */
  const [gap, setGap] = useState<number>();
  const [failed, setFailed] = useState(false);
  const byName = new Map(boxes.map((box) => [box.name, box]));
  // A box that came or went since, such as an app just removed.
  const shown = [
    ...order.filter((name) => byName.has(name)),
    ...boxes.map(({ name }) => name).filter((name) => !order.includes(name)),
  ];

  async function move(name: string, to: number): Promise<void> {
    const from = shown.indexOf(name);
    const next = shown.toSpliced(from, 1).toSpliced(to > from ? to - 1 : to, 0, name);
    if (next.every((each, index) => each === shown[index])) return;
    setOrder(next);
    setFailed(false);
    try {
      await arrangeBoxes(next);
    } catch {
      setOrder(shown);
      setFailed(true);
    }
  }

  function hold(event: PointerEvent, name: string): void {
    const target = event.target as Element;
    if (target.closest('h2') && !target.closest('a, button')) setHeld(name);
  }

  function over(event: DragEvent, index: number): void {
    if (!dragged) return;
    event.preventDefault();
    const { top, height } = event.currentTarget.getBoundingClientRect();
    setGap(event.clientY < top + height / 2 ? index : index + 1);
  }

  function release(): void {
    setHeld(undefined);
    setDragged(undefined);
    setGap(undefined);
  }

  return (
    <>
      {failed && <ErrorText>{t('failed')}</ErrorText>}
      <ul className={[styles.boxes, dragged && styles.dragging].filter(Boolean).join(' ')}>
        {shown.map((name, index) => {
          const box = byName.get(name);
          if (!box) return null;
          return (
            <li
              key={name}
              data-box={name}
              className={[
                styles.box,
                name === dragged && styles.dragged,
                gap === index && styles.before,
                gap === shown.length && index === shown.length - 1 && styles.after,
              ]
                .filter(Boolean)
                .join(' ')}
              draggable={held === name}
              onPointerDown={(event) => hold(event, name)}
              onPointerUp={release}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                // Some browsers drag nothing that carries no data.
                event.dataTransfer.setData('application/x-orkult-box', name);
                setDragged(name);
              }}
              onDragOver={(event) => over(event, index)}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged && gap !== undefined) void move(dragged, gap);
              }}
              onDragEnd={release}
            >
              <span className={styles.arrows}>
                <button
                  type="button"
                  aria-label={t('up', { title: box.title })}
                  aria-disabled={index === 0}
                  onClick={() => move(name, Math.max(0, index - 1))}
                >
                  ▲
                </button>
                <button
                  type="button"
                  aria-label={t('down', { title: box.title })}
                  aria-disabled={index === shown.length - 1}
                  onClick={() => move(name, Math.min(shown.length, index + 2))}
                >
                  ▼
                </button>
              </span>
              {box.node}
            </li>
          );
        })}
      </ul>
    </>
  );
}
