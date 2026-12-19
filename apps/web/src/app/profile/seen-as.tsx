'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import styles from './profile.module.css';

type SeenAsProps = { current: number; audiences: { value: number; label: string }[] };

/** "Quem vê meu perfil assim?": the owner's own profile as each audience sees it. */
export function SeenAs({ current, audiences }: SeenAsProps) {
  const t = useTranslations('Profile');
  const router = useRouter();
  return (
    <label className={styles.seenAs}>
      {t('seenAs')}
      <select
        value={current}
        onChange={(event) => router.replace(`/profile?seenAs=${event.target.value}`)}
      >
        {audiences.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
