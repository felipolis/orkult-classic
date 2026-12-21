import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { auditStep } from '../../panel/labels.ts';
import { auditLink, caseLink } from '../../panel/links.ts';
import { PanelPage } from '../../panel/panel-page.tsx';
import { cardsById, nameOf } from '../../panel/people.ts';
import { requireStaff } from '../../panel/staff.ts';
import { dateWriter } from '../../panel/when.ts';
import { moderation } from '../../server/services.ts';
import { unlessInvalid } from '../../server/unless-invalid.ts';
import styles from './audit.module.css';

type AuditPageProps = { searchParams: Promise<{ depois?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  await requireStaff();
  return { title: 'registro' };
}

/**
 * Everything the staff did and looked at, newest first. Kept five years, even after the case
 * itself is gone: it is what answers for what was done.
 */
export default async function AuditPage({ searchParams }: AuditPageProps) {
  const { depois } = await searchParams;
  const staff = await requireStaff();
  // A page mark that cannot be one, typed or forged, is no page.
  const page = await unlessInvalid(
    moderation().listAudit({ staffId: staff.userId, after: depois ?? '' }),
  );
  if (!page) notFound();
  const { entries, next } = page;
  const [cards, write] = await Promise.all([
    cardsById(entries.map(({ staffId }) => staffId)),
    dateWriter(),
  ]);

  return (
    <PanelPage signedInAs={staff.email}>
      <Frame title="Registro da equipe" heading="h1" large>
        {entries.length === 0 ? (
          <p className={styles.empty}>Nada registrado ainda.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>quando</th>
                <th>quem</th>
                <th>o quê</th>
                <th>caso</th>
                <th>nota</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const { step, until } = auditStep(entry.what);
                return (
                  <tr key={index}>
                    <td className={styles.when}>{write(entry.doneAt)}</td>
                    <td>{nameOf(cards, entry.staffId)}</td>
                    <td>
                      {step}
                      {until && ` até ${write(until)}`}
                    </td>
                    <td>
                      {entry.caseId ? <a href={caseLink(entry.caseId)}>nº {entry.caseId}</a> : '—'}
                    </td>
                    <td className={styles.note}>{entry.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {next && (
          <p className={styles.more}>
            <a href={auditLink(next)}>mais antigos »</a>
          </p>
        )}
      </Frame>
    </PanelPage>
  );
}
