import { Frame, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { auditStep, TEAM_STEPS } from '../../panel/labels.ts';
import { caseLink, type RecordName, recordLink } from '../../panel/links.ts';
import { PanelPage } from '../../panel/panel-page.tsx';
import { staffById, staffNameOf } from '../../panel/people.ts';
import { dateWriter } from '../../panel/when.ts';
import { moderation, staffService } from '../../server/services.ts';
import { unlessRefused } from '../../server/unless-refused.ts';
import { requireStaff } from '../../session/session.ts';
import styles from './record.module.css';

export const metadata: Metadata = { title: 'registro' };

type Asked = { staffId: string; after: string };

type RecordPageProps = { searchParams: Promise<{ de?: string; depois?: string }> };

/**
 * Everything the staff did and looked at, and who came in and who let them, newest first. Kept
 * five years, even after a case or a person of the staff is gone: it is what answers for what
 * was done. For whoever manages the team.
 */
export default async function RecordPage({ searchParams }: RecordPageProps) {
  const { de, depois: after = '' } = await searchParams;
  const staff = await requireStaff();
  const record: RecordName = de === 'equipe' ? 'equipe' : 'casos';
  // A page mark that cannot be one, typed or forged, is no page; neither is this for a moderator.
  const asked = { staffId: staff.memberId, after };
  const { table, next } = record === 'equipe' ? await teamRecord(asked) : await casesRecord(asked);

  return (
    <PanelPage staff={staff}>
      <Frame title="Registro" heading="h1" large>
        <Tabs
          label="Registros"
          current={record}
          tabs={[
            { key: 'casos', label: 'Casos e aplicativos', href: recordLink('casos') },
            { key: 'equipe', label: 'Equipe', href: recordLink('equipe') },
          ]}
        />
        {table || <p className={styles.empty}>Nada registrado ainda.</p>}
        {next && (
          <p className={styles.more}>
            <a href={recordLink(record, next)}>mais antigos »</a>
          </p>
        )}
      </Frame>
    </PanelPage>
  );
}

/** What was done to the cases and the apps, as Moderação keeps it. */
async function casesRecord(asked: Asked) {
  const { entries, next } = (await unlessRefused(moderation().listAudit(asked))) ?? notFound();
  const [names, write] = await Promise.all([
    staffById(entries.map(({ staffId }) => staffId)),
    dateWriter(),
  ]);
  const table = entries.length > 0 && (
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
              <td>{staffNameOf(names, entry.staffId)}</td>
              <td>
                {step}
                {until && ` até ${write(until)}`}
              </td>
              <td className={styles.case}>
                {entry.caseId ? <a href={caseLink(entry.caseId)}>nº {entry.caseId}</a> : '—'}
              </td>
              <td className={styles.note}>{entry.note}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  return { table, next };
}

/** Who came in, was invited and was removed, as Equipe keeps it. */
async function teamRecord(asked: Asked) {
  const { entries, next } = (await unlessRefused(staffService().listRecord(asked))) ?? notFound();
  const [names, write] = await Promise.all([
    staffById(entries.flatMap(({ staffId, aboutId }) => [staffId, aboutId])),
    dateWriter(),
  ]);
  const table = entries.length > 0 && (
    <table className={styles.table}>
      <thead>
        <tr>
          <th>quando</th>
          <th>quem</th>
          <th>o quê</th>
          <th>endereço de rede</th>
        </tr>
      </thead>
      <tbody>
        {entries.map(({ doneAt, staffId, step, aboutId, clientAddress }, index) => (
          <tr key={index}>
            <td className={styles.when}>{write(doneAt)}</td>
            <td>{staffId ? staffNameOf(names, staffId) : 'comando no servidor'}</td>
            <td>
              {TEAM_STEPS[step]}
              {aboutId && ` ${staffNameOf(names, aboutId)}`}
            </td>
            <td className={styles.when}>{clientAddress || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return { table, next };
}
