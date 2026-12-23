'use client';

import { MAX_KARMA } from '@orkult/contracts/people-rules';
import type { Given } from '@orkult/contracts/profiles';
import Image, { type StaticImageData } from 'next/image';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import cool from './icons/cool.png';
import fan from './icons/fan.png';
import sexy from './icons/sexy.png';
import trusty from './icons/trusty.png';
import styles from './rating.module.css';
import { rate, setFan } from './rating-actions.ts';

type Scores = Pick<Given, 'trusty' | 'cool' | 'sexy'>;

const CATEGORIES: { key: keyof Scores; icon: StaticImageData }[] = [
  { key: 'trusty', icon: trusty },
  { key: 'cool', icon: cool },
  { key: 'sexy', icon: sexy },
];

/**
 * The star and the karma icons beside a friend on one's own friends page. Each click is saved at
 * once, as in 2008; nobody learns who gave what. Clicking the last lit icon again lowers it by one.
 */
export function Rating({ given, name }: { given: Given; name: string }) {
  const t = useTranslations('Rating');
  const [isFan, setIsFan] = useState(given.fan);
  const [scores, setScores] = useState<Scores>(given);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const save = (change: () => Promise<boolean>, undo: () => void) =>
    startTransition(async () => {
      const saved = await change().catch(() => false);
      setFailed(!saved);
      if (!saved) undo();
    });

  const toggleFan = () => {
    const next = !isFan;
    setIsFan(next);
    save(
      () => setFan(given.userId, next),
      () => setIsFan(!next),
    );
  };

  const score = (key: keyof Scores, level: number) => {
    const before = scores;
    const next = { ...scores, [key]: scores[key] === level ? level - 1 : level };
    setScores(next);
    save(
      () => rate(given.userId, next),
      () => setScores(before),
    );
  };

  return (
    <div className={styles.rating}>
      <button
        type="button"
        className={isFan ? styles.on : styles.off}
        aria-pressed={isFan}
        title={t(isFan ? 'fanOn' : 'fanOff', { name })}
        onClick={toggleFan}
      >
        <Image src={fan} alt={t('fan')} width={16} height={16} />
      </button>
      {CATEGORIES.map(({ key, icon }) => (
        <fieldset key={key} className={styles.category} aria-label={t(key)}>
          {Array.from({ length: MAX_KARMA }, (_, index) => {
            const level = index + 1;
            return (
              <button
                key={level}
                type="button"
                className={scores[key] >= level ? styles.on : styles.off}
                aria-pressed={scores[key] >= level}
                title={t('level', { category: t(key), level, most: MAX_KARMA })}
                onClick={() => score(key, level)}
              >
                <Image src={icon} alt="" width={16} height={16} />
              </button>
            );
          })}
        </fieldset>
      ))}
      {failed && <span className={styles.failed}>{t('failed')}</span>}
    </div>
  );
}
