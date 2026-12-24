import { Queue } from '@orkult/contracts/moderation';
import { Frame, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PanelPage } from '@/components/panel-page.tsx';
import { requireStaff } from '@/features/session/session.ts';
import { DECISION_NAMES, KIND_NAMES, REASON_NAMES } from '@/lib/labels.ts';
import { caseLink, type QueueName, queueLink } from '@/lib/links.ts';
import { dateWriter } from '@/lib/when.ts';
import { cardsById, nameOf, staffById, staffNameOf } from '@/server/people.ts';
import { moderation } from '@/server/services.ts';
import { unlessRefused } from '@/server/unless-refused.ts';
import styles from './queue.module.css';

const QUEUES: Record<QueueName, { queue: Queue; title: string; empty: string }> = {
  abertos: {
    queue: Queue.QUEUE_OPEN,
    title: 'Casos abertos',
    empty: 'Nenhum caso esperando. A fila está limpa.',
  },
  meus: { queue: Queue.QUEUE_MINE, title: 'Meus casos', empty: 'Você não pegou nenhum caso.' },
  decididos: {
    queue: Queue.QUEUE_CLOSED,
    title: 'Decididos',
    empty: 'Nenhum caso foi decidido ainda.',
  },
};

type QueuePageProps = { searchParams: Promise<{ fila?: string; depois?: string }> };

export async function generateMetadata({ searchParams }: QueuePageProps): Promise<Metadata> {
  // The template of the layout reaches only the pages under it, not this one beside it.
  const { title } = QUEUES[queueNameOf((await searchParams).fila)];
  return { title: { absolute: `orkult - painel - ${title}` } };
}

/**
 * A queue of cases: the open ones with the illegal first, then the most reported, then the
 * oldest; the ones taken by whoever looks; or the decided ones, newest first.
 */
export default async function QueuePage({ searchParams }: QueuePageProps) {
  const params = await searchParams;
  const staff = await requireStaff();
  const name = queueNameOf(params.fila);
  const { queue, title, empty } = QUEUES[name];
  // A page mark that cannot be one, typed or forged, is no page.
  const page = await unlessRefused(
    moderation().listCases({ staffId: staff.memberId, queue, after: params.depois ?? '' }),
  );
  if (!page) notFound();
  const { cases, next } = page;
  const [cards, names, write] = await Promise.all([
    cardsById(cases.map(({ content }) => content?.authorId ?? '')),
    staffById(cases.map(({ takenBy }) => takenBy)),
    dateWriter(),
  ]);
  const decided = queue === Queue.QUEUE_CLOSED;

  return (
    <PanelPage staff={staff}>
      <Frame title={title} heading="h1" large>
        <Tabs
          label="Filas"
          current={name}
          tabs={(Object.keys(QUEUES) as QueueName[]).map((key) => ({
            key,
            label: QUEUES[key].title,
            href: queueLink(key),
          }))}
        />
        {cases.length === 0 ? (
          <p className={styles.empty}>{empty}</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>o quê</th>
                <th>de quem</th>
                <th>motivo</th>
                <th className={styles.number}>denúncias</th>
                <th>aberto em</th>
                <th>{decided ? 'decisão' : 'com'}</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((each) => (
                <tr key={each.caseId} className={each.illegal ? styles.illegal : undefined}>
                  <td>
                    <a href={caseLink(each.caseId)}>{KIND_NAMES[each.content?.kind ?? 0]}</a>
                    {each.illegal && <span className={styles.badge}>ilegal</span>}
                    {each.dueAt && !decided && (
                      <span className={styles.due}>até {write(each.dueAt)}</span>
                    )}
                    {each.held && <span className={styles.held}>retido</span>}
                  </td>
                  <td>{nameOf(cards, each.content?.authorId ?? '')}</td>
                  <td>{REASON_NAMES[each.reason]}</td>
                  <td className={styles.number}>{each.reporters}</td>
                  <td>{write(each.openedAt)}</td>
                  <td>
                    {decided
                      ? DECISION_NAMES[each.decision]
                      : each.takenBy
                        ? staffNameOf(names, each.takenBy)
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {next && (
          <p className={styles.more}>
            <a href={queueLink(name, next)}>mais casos »</a>
          </p>
        )}
      </Frame>
    </PanelPage>
  );
}

function queueNameOf(asked: string | undefined): QueueName {
  return asked === 'meus' || asked === 'decididos' ? asked : 'abertos';
}
