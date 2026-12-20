'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { askChat } from './chat-api.ts';
import { chose, useChat } from './chat-store.ts';
import styles from './presence-choice.module.css';
import { PresenceDot } from './presence-dot.tsx';
import { CHOICES, type ChoiceName } from './shapes.ts';
import { useDismiss } from './use-dismiss.ts';

/** "disponível ▾" under the person's name, as in the left column of late 2008. */
export function PresenceChoice() {
  const t = useTranslations('Chat');
  const { on, choice } = useChat();
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  useDismiss(holder, open, close);

  if (!on) return null;

  const choose = async (next: ChoiceName) => {
    setOpen(false);
    const before = choice;
    chose(next);
    const answer = await askChat('choice', { choice: next });
    if (!answer.ok) chose(before);
  };

  return (
    <div className={styles.holder} ref={holder}>
      <button
        type="button"
        className={styles.current}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <PresenceDot presence={choice} />
        {t(`choice.${choice}`)}
        <span aria-hidden className={styles.arrow}>
          ▾
        </span>
      </button>
      {open && (
        <ul className={styles.menu}>
          {CHOICES.map((each) => (
            <li key={each}>
              <button
                type="button"
                aria-pressed={each === choice}
                className={styles.option}
                onClick={() => choose(each)}
              >
                <PresenceDot presence={each} />
                {t(`choice.${each}`)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
