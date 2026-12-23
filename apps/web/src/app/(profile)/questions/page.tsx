import { Relation } from '@orkult/contracts/friends';
import { QUESTIONS_PER_PAGE } from '@orkult/contracts/question-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { closeFriendsOf } from '@/features/friends/close-friends.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { AskForm } from '@/features/questions/ask-form.tsx';
import { questionsLink } from '@/features/questions/links.ts';
import { QuestionItem } from '@/features/questions/question-item.tsx';
import { type QuestionView, viewsOf } from '@/features/questions/question-view.ts';
import { LiveRedraw } from '@/lib/use-live-redraw.ts';
import { questions } from '@/server/questions.ts';
import styles from './questions.module.css';

type QuestionsPageProps = {
  searchParams: Promise<{ uid?: string; page?: string; asked?: string }>;
};

export async function generateMetadata({ searchParams }: QuestionsPageProps): Promise<Metadata> {
  const t = await getTranslations('Questions');
  const page = await pageOwner((await searchParams).uid);
  if (!page) return { title: (await getTranslations('NotFound'))('title') };
  return { title: page.own ? t('title') : t('theirs', { name: fullName(page.owner.card) }) };
}

/**
 * "Pergunte aos amigos" (Ask Friends, November 2007). On one's own page, a question to ask, the
 * ones friends asked, and one's own with their answers; on a friend's, what they asked. No
 * capture of the page was found: its layout follows the testimonials [inferred].
 */
export default async function QuestionsPage({ searchParams }: QuestionsPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const number = pageOf(params.page);
  const t = await getTranslations('Questions');
  const viewerId = person.account.userId;
  const askerId = owner.card.userId;
  const [list, relation] = await Promise.all([
    questions().listQuestions({ askerId, viewerId, page: number }),
    own ? undefined : relationBetween(viewerId, askerId),
  ]);
  const asked = await viewsOf(list.questions);
  const link = (to: number) => questionsLink(own ? undefined : askerId, to);
  const closed = !own && relation?.relation !== Relation.RELATION_FRIEND;
  const heading = own
    ? t('mine', { count: list.total })
    : t('theirs', { name: fullName(owner.card) });

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      {own && <LiveRedraw />}
      <Frame
        title={own ? t('title') : heading}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            {!own && (
              <>
                <a href={profileLink(askerId)}>{fullName(owner.card)}</a> &gt;{' '}
              </>
            )}
            {t('title')}
          </>
        }
      >
        {own && number === 1 && <AskAndAnswer userId={viewerId} askedId={params.asked} />}
        <section className={styles.section}>
          {own && <h2>{heading}</h2>}
          {list.total === 0 ? (
            <p className={styles.empty}>
              {t(own ? 'noneMine' : closed ? 'closed' : 'noneTheirs', {
                name: owner.card.firstName,
              })}
            </p>
          ) : (
            <>
              <PageNav page={number} total={list.total} link={link} perPage={QUESTIONS_PER_PAGE} />
              <QuestionList list={asked} viewerId={viewerId} back={link(number)} />
            </>
          )}
        </section>
      </Frame>
    </PageLayout>
  );
}

/** The top of one's own page: the form, and what friends asked. */
async function AskAndAnswer({ userId, askedId }: { userId: string; askedId?: string }) {
  const t = await getTranslations('Questions');
  const [friends, toAnswer] = await Promise.all([
    closeFriendsOf(userId),
    questions().listToAnswer({ userId }),
  ]);
  const waiting = await viewsOf(toAnswer.questions);
  return (
    <>
      {askedId && (
        <p className={styles.asked} role="status">
          {t('asked')}
        </p>
      )}
      <AskForm key={askedId} friends={friends} />
      {waiting.length > 0 && (
        <section className={styles.section}>
          <h2>{t('toAnswer', { count: toAnswer.total })}</h2>
          <QuestionList list={waiting} viewerId={userId} waiting back={questionsLink()} />
        </section>
      )}
    </>
  );
}

type QuestionListProps = {
  list: QuestionView[];
  viewerId: string;
  waiting?: boolean;
  back: string;
};

function QuestionList({ list, ...item }: QuestionListProps) {
  return (
    <ul className={styles.list}>
      {list.map((question) => (
        <QuestionItem key={question.id} question={question} {...item} />
      ))}
    </ul>
  );
}
