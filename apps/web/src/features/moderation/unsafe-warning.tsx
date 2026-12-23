import { Frame, SmallButtonLink } from '@orkult/ui';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import type { Person } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { settingsLink } from '@/features/settings/links.ts';
import unsafeIcon from './unsafe.png';
import styles from './unsafe-warning.module.css';

/** The address flag of someone who read the warning and went on. */
export const WARNED = 'warned';

/** The same page, past the warning. */
export function pastWarning(path: string, params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) if (value) search.set(name, value);
  search.set(WARNED, '1');
  return `${path}?${search}`;
}

type UnsafeWarningProps = {
  kind: 'profile' | 'community' | 'photo';
  /** Whoever looks, whose own column stands beside; nobody, for a shared album's link. */
  viewer: Person | undefined;
  /** Where "continue" leads: the page itself, past the warning. */
  onward: string;
};

/**
 * Stands before a profile, community or photo the staff marked unsafe, for whoever keeps the
 * safety filter on. The wording is ours: no capture of the 2008 warning was found.
 */
export async function UnsafeWarning({ kind, viewer, onward }: UnsafeWarningProps) {
  const t = await getTranslations('Unsafe');
  return (
    <PageLayout
      signedInAs={viewer?.account}
      side={viewer && <PersonColumn owner={viewer.profile} />}
    >
      <Frame title={t(`title.${kind}`)} heading="h1" large>
        <div className={styles.warning}>
          <Image className={styles.icon} src={unsafeIcon} alt="" width={80} height={80} />
          <div>
            <p>{t('explanation')}</p>
            <div className={styles.choices}>
              <SmallButtonLink href={onward}>{t('onward')}</SmallButtonLink>
              <SmallButtonLink href="/home">{t('back')}</SmallButtonLink>
            </div>
            <p className={styles.setting}>
              {t.rich('setting', {
                link: (words) => <a href={settingsLink('general')}>{words}</a>,
              })}
            </p>
          </div>
        </div>
      </Frame>
    </PageLayout>
  );
}
