import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { SAFERNET_LINK } from '@/features/moderation/links.ts';
import { type ReasonKey, reasonsOf, reportedKindOf } from '@/features/moderation/reasons.ts';
import { ReportForm } from '@/features/moderation/report-form.tsx';
import { reportTargetOf } from '@/features/moderation/report-target.tsx';
import { requirePerson } from '@/features/people/person.ts';
import styles from './report.module.css';

type ReportPageProps = { searchParams: Promise<{ kind?: string; id?: string; sent?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Report'))('title') };
}

/**
 * "denunciar abuso", for a profile, a community, a photo or a chat: what is reported, the
 * reasons, and the notice the TAC of 2008 asked for. Sent, the same page says what comes next.
 */
export default async function ReportPage({ searchParams }: ReportPageProps) {
  const { kind: kindName, id = '', sent } = await searchParams;
  const kind = reportedKindOf(kindName);
  const person = await requirePerson();
  const target = kind && (await reportTargetOf(person, kind, id));
  if (!kind || !target) notFound();
  const t = await getTranslations('Report');
  // Each kind words the same reason its own way.
  const labels: Partial<Record<ReasonKey, string>> = (await getMessages()).Report.reasons[kind];
  const reasons = reasonsOf(kind).map(({ reason, key }) => ({ reason, label: labels[key] ?? key }));

  return (
    <PageLayout signedInAs={person.account} side={target.side}>
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={target.link}>{target.name}</a> &gt;{' '}
            {t('title')}
          </>
        }
      >
        <div className={styles.target}>
          <a href={target.link}>{target.picture}</a>
          <div>
            <a className={styles.name} href={target.link}>
              {target.name}
            </a>
            <p className={styles.copy}>{t(`copy.${kind}`)}</p>
          </div>
        </div>
        {sent === undefined ? (
          <ReportForm kind={kind} id={id} reasons={reasons} back={target.link} />
        ) : (
          <div className={styles.sent} role="status">
            <p className={styles.thanks}>{t('thanks')}</p>
            <p>{t('next')}</p>
            <p>
              <a href={target.link}>{t('back', { name: target.name })}</a>
            </p>
          </div>
        )}
        <aside className={styles.law}>
          <strong>{t('keepClean')}</strong> {t('crime')}{' '}
          <a href={SAFERNET_LINK} rel="noopener" target="_blank">
            {t('safernet')}
          </a>
        </aside>
      </Frame>
    </PageLayout>
  );
}
