import { Action } from '@orkult/contracts/moderation';
import { actionsFor } from '@orkult/contracts/moderation-actions';
import { REPORTS_SHOWN } from '@orkult/contracts/moderation-rules';
import { manages } from '@orkult/contracts/staff-roles';
import { Frame, LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { decide, holdCase, releaseCase, takeCase } from '../../panel/actions.ts';
import { contentLink, profileLink } from '../../panel/content-link.ts';
import {
  ACTION_NAMES,
  auditStep,
  DECISION_NAMES,
  KIND_NAMES,
  REASON_NAMES,
} from '../../panel/labels.ts';
import { queueLink } from '../../panel/links.ts';
import { PanelPage } from '../../panel/panel-page.tsx';
import { cardsById, nameOf, staffById, staffNameOf } from '../../panel/people.ts';
import { SUSPENSION_DAYS } from '../../panel/suspension.ts';
import { dateWriter } from '../../panel/when.ts';
import { moderation } from '../../server/services.ts';
import { unlessRefused } from '../../server/unless-refused.ts';
import { requireStaff } from '../../session/session.ts';
import styles from './case.module.css';

type CasePageProps = { searchParams: Promise<{ id?: string; erro?: string }> };

export const metadata: Metadata = { title: 'caso' };

/** What a decision that did not happen says. */
const ERRORS: Record<string, string> = {
  escolha: 'Escolha o que fazer.',
  dias: 'Escolha por quanto tempo suspender.',
  'nao-pegou': 'Pegue o caso antes de decidir: outra pessoa da equipe pode estar com ele.',
  decidido: 'Este caso já foi decidido.',
  'nao-cabe': 'Isto não se aplica a este caso.',
};

/**
 * A case: the copy kept when it was reported, who reported it and why, what was done with it,
 * and, to whoever took it, the decision. Opening it is written in the record.
 */
export default async function CasePage({ searchParams }: CasePageProps) {
  const { id = '', erro } = await searchParams;
  const staff = await requireStaff();
  const found = await unlessRefused(moderation().getCase({ staffId: staff.memberId, caseId: id }));
  const summary = found?.summary;
  const content = summary?.content;
  if (!found || !summary || !content) notFound();
  const { evidence, reports } = found;
  // Every look is in the record; here only what was done to the case, or each visit would bury it.
  const history = found.history.filter(({ what }) => what !== 'looked');
  const [cards, names, write] = await Promise.all([
    cardsById([
      content.authorId,
      ...reports.flatMap(({ reporterId, genuineProfileId }) => [reporterId, genuineProfileId]),
      ...(evidence?.lines ?? []).map(({ authorId }) => authorId),
    ]),
    staffById([summary.takenBy, ...history.map(({ staffId }) => staffId)]),
    dateWriter(),
  ]);
  const decided = summary.decision !== Action.ACTION_UNSPECIFIED;
  const mine = summary.takenBy === staff.memberId;
  const live = contentLink(content);
  const actions = actionsFor(content);
  const image = evidence?.image.length
    ? `data:image/jpeg;base64,${Buffer.from(evidence.image).toString('base64')}`
    : undefined;

  return (
    <PanelPage staff={staff}>
      <Frame
        title={`${KIND_NAMES[content.kind]} de ${nameOf(cards, content.authorId)}`}
        heading="h1"
        large
        trail={
          <>
            <a href={queueLink('abertos')}>Casos abertos</a> &gt; caso
          </>
        }
      >
        <dl className={styles.facts}>
          <dt>motivo mais citado</dt>
          <dd>
            {REASON_NAMES[summary.reason]}
            {summary.illegal && <span className={styles.badge}>ilegal</span>}
          </dd>
          <dt>denúncias</dt>
          <dd>{summary.reporters}</dd>
          <dt>aberto em</dt>
          <dd>{write(summary.openedAt)}</dd>
          {summary.dueAt && (
            <>
              <dt>responder até</dt>
              <dd>{write(summary.dueAt)}</dd>
            </>
          )}
          <dt>situação</dt>
          <dd>
            {decided
              ? DECISION_NAMES[summary.decision]
              : summary.takenBy
                ? `com ${mine ? 'você' : staffNameOf(names, summary.takenBy)}`
                : 'esperando alguém pegar'}
            {summary.held && <span className={styles.held}>retido para a Justiça</span>}
          </dd>
          {live && (
            <>
              <dt>no site</dt>
              <dd>
                <a href={live} target="_blank" rel="noopener">
                  ver como está agora
                </a>
              </dd>
            </>
          )}
        </dl>
      </Frame>

      <Frame title="Cópia guardada na denúncia">
        {(image || evidence?.title || evidence?.text) && (
          <div className={styles.copy}>
            {image && (
              // biome-ignore lint/performance/noImgElement: the copy itself, a few kilobytes kept with the case.
              <img className={styles.picture} src={image} alt="cópia da imagem denunciada" />
            )}
            <div>
              {evidence?.title && <p className={styles.copyTitle}>{evidence.title}</p>}
              {evidence?.text && <p className={styles.copyText}>{evidence.text}</p>}
            </div>
          </div>
        )}
        {!image && !evidence?.title && !evidence?.text && !evidence?.lines.length && (
          <p className={styles.none}>A denúncia não trouxe cópia.</p>
        )}
        {evidence && evidence.lines.length > 0 && (
          <ol className={styles.lines}>
            {evidence.lines.map((line, index) => (
              <li key={index}>
                <span className={styles.when}>{write(line.saidAt)}</span>{' '}
                <b>{line.authorId ? nameOf(cards, line.authorId) : 'quem saiu do orkult'}:</b>{' '}
                {line.text}
              </li>
            ))}
          </ol>
        )}
      </Frame>

      <Frame
        title={
          reports.length < REPORTS_SHOWN
            ? `Denúncias (${reports.length})`
            : `Denúncias (as ${REPORTS_SHOWN} mais recentes)`
        }
      >
        <ul className={styles.reports}>
          {reports.map((report) => (
            <li key={`${report.reporterId}-${report.reportedAt?.getTime()}`}>
              <p>
                <b>
                  {report.reporterId ? nameOf(cards, report.reporterId) : 'verificação automática'}
                </b>{' '}
                · {REASON_NAMES[report.reason]} ·{' '}
                <span className={styles.when}>{write(report.reportedAt)}</span>
              </p>
              {report.genuineProfileId && (
                <p>
                  Perfil verdadeiro:{' '}
                  <a href={profileLink(report.genuineProfileId)} target="_blank" rel="noopener">
                    {nameOf(cards, report.genuineProfileId)}
                  </a>
                </p>
              )}
              {report.details && <p className={styles.details}>{report.details}</p>}
            </li>
          ))}
        </ul>
      </Frame>

      <Frame title="Decisão">
        {erro && ERRORS[erro] && (
          <p className={styles.error} role="alert">
            {ERRORS[erro]}
          </p>
        )}
        {decided ? (
          <p className={styles.state}>
            Decidido: <b>{DECISION_NAMES[summary.decision]}</b>.
          </p>
        ) : mine ? (
          <form action={decide} className={styles.decide}>
            <input type="hidden" name="case" value={summary.caseId} />
            <fieldset>
              <legend>O que fazer</legend>
              {actions.map((action) => (
                <label key={action}>
                  <input type="radio" name="action" value={action} required />
                  {ACTION_NAMES[action]}
                  {action === Action.ACTION_SUSPEND && (
                    <select name="days" defaultValue="7" aria-label="por quanto tempo">
                      {SUSPENSION_DAYS.map((days) => (
                        <option key={days} value={days}>
                          {days === 1 ? 'por 1 dia' : `por ${days} dias`}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              ))}
            </fieldset>
            <label className={styles.note}>
              Nota para o registro (opcional)
              <textarea name="note" rows={3} maxLength={1000} />
            </label>
            <div className={styles.buttons}>
              <SmallButton>decidir</SmallButton>
              <SmallButton formAction={releaseCase} formNoValidate>
                soltar o caso
              </SmallButton>
            </div>
          </form>
        ) : (
          <form action={takeCase} className={styles.take}>
            <input type="hidden" name="case" value={summary.caseId} />
            <p className={styles.state}>
              {summary.takenBy
                ? `${staffNameOf(names, summary.takenBy)} está com este caso.`
                : 'Ninguém pegou este caso ainda.'}
            </p>
            {!summary.takenBy && <SmallButton>pegar o caso</SmallButton>}
            {summary.takenBy && manages(staff) && (
              <SmallButton formAction={releaseCase}>devolver à fila</SmallButton>
            )}
          </form>
        )}
        <form action={holdCase} className={styles.hold}>
          <input type="hidden" name="case" value={summary.caseId} />
          <input type="hidden" name="held" value={summary.held ? 'nao' : 'sim'} />
          <LinkButton>
            {summary.held ? 'liberar a retenção' : 'reter para a Justiça (guarda além do prazo)'}
          </LinkButton>
        </form>
      </Frame>

      <Frame title="Histórico">
        {history.length === 0 ? (
          <p className={styles.none}>Nada ainda.</p>
        ) : (
          <ol className={styles.history}>
            {history.map((entry, index) => {
              const { step, until } = auditStep(entry.what);
              return (
                <li key={index}>
                  <span className={styles.when}>{write(entry.doneAt)}</span>{' '}
                  <b>{staffNameOf(names, entry.staffId)}</b> {step}
                  {until && ` até ${write(until)}`}
                  {entry.note && <span className={styles.details}> — {entry.note}</span>}
                </li>
              );
            })}
          </ol>
        )}
      </Frame>
    </PanelPage>
  );
}
