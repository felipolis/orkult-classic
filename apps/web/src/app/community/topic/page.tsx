import { ContentDenial, type PostCursor } from '@orkult/contracts/communities';
import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { deletePost, deleteTopic } from '../../../communities/actions.ts';
import { communityView } from '../../../communities/community.ts';
import { CommunityColumn } from '../../../communities/community-column.tsx';
import { CommunityNote } from '../../../communities/community-note.tsx';
import { DeniedPage } from '../../../communities/content-denied.tsx';
import { communityLink, forumLink, topicLink } from '../../../communities/links.ts';
import { ManageIcon } from '../../../communities/manage-icon.tsx';
import { PostForm } from '../../../communities/post-form.tsx';
import { ReportThis } from '../../../communities/report-spam.tsx';
import { FormattedHtml } from '../../../formatting/formatted-html.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { cardsOf, requirePerson } from '../../../people/person.ts';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { communities } from '../../../server/communities.ts';
import { unlessInvalid } from '../../../server/connect.ts';
import styles from './topic.module.css';

type TopicPageProps = {
  searchParams: Promise<{
    tid?: string;
    at?: string;
    after?: string;
    before?: string;
    note?: string;
  }>;
};

function cursorOf({ at, after, before }: Awaited<TopicPageProps['searchParams']>): PostCursor {
  if (after) return { at: { $case: 'after', value: after } };
  if (before) return { at: { $case: 'before', value: before } };
  return at === 'last'
    ? { at: { $case: 'last', value: true } }
    : { at: { $case: 'first', value: true } };
}

async function topicOf(params: Awaited<TopicPageProps['searchParams']>) {
  const person = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().getTopic({
      topicId: params.tid ?? '',
      viewerId: person.account.userId,
      cursor: cursorOf(params),
    }),
    { outcome: undefined },
  );
  return outcome;
}

export async function generateMetadata({ searchParams }: TopicPageProps): Promise<Metadata> {
  const outcome = await topicOf(await searchParams);
  return {
    title:
      outcome?.$case === 'topic'
        ? outcome.value.topic?.title
        : (await getTranslations('Forum'))('title'),
  };
}

/**
 * A topic (CommMsgs of 2008): its posts, the oldest first, ten a page, each with its author and
 * time, or no name when it was posted anonymously; the author, the owner and moderators take one
 * away, and members answer at the end.
 */
export default async function TopicPage({ searchParams }: TopicPageProps) {
  const params = await searchParams;
  const outcome = await topicOf(params);
  const gone =
    !outcome ||
    (outcome.$case === 'denial' &&
      [ContentDenial.CONTENT_DENIAL_NOT_FOUND, ContentDenial.CONTENT_DENIAL_NO_COMMUNITY].includes(
        outcome.value,
      ));
  if (gone) notFound();
  if (outcome.$case === 'denial') {
    const { account } = await requirePerson();
    return (
      <DeniedPage
        signedInAs={account}
        title={(await getTranslations('Forum'))('title')}
        denial={outcome.value}
      />
    );
  }
  const { topic, posts, moreBefore, moreAfter, mayDelete, mayReply } = outcome.value;
  if (!topic) notFound();
  const view = await communityView(topic.communityId);
  if (!view) notFound();
  const t = await getTranslations('Topic');
  const format = await getFormatter();
  const viewerId = view.person.account.userId;
  const cards = await cardsOf([...new Set(posts.flatMap(({ authorId }) => authorId || []))]);
  const cardOf = new Map(cards.map((card) => [card.userId, card]));
  const { community } = view;
  const first = posts[0];
  const last = posts.at(-1);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={communityLink(community.id)}>{community.name}</a> &gt;{' '}
      <a href={forumLink(community.id)}>{t('forum')}</a> &gt; {topic.title}
    </>
  );
  const nav = (
    <nav className={styles.pages} aria-label={t('pages')}>
      {moreBefore && first ? (
        <>
          <a href={topicLink(topic.id)}>{t('first')}</a>
          <a href={topicLink(topic.id, { before: first.id })}>&lt; {t('previous')}</a>
        </>
      ) : (
        <>
          <span>{t('first')}</span>
          <span>&lt; {t('previous')}</span>
        </>
      )}
      {moreAfter && last ? (
        <>
          <a href={topicLink(topic.id, { after: last.id })}>{t('next')} &gt;</a>
          <a href={topicLink(topic.id, 'last')}>{t('last')}</a>
        </>
      ) : (
        <>
          <span>{t('next')} &gt;</span>
          <span>{t('last')}</span>
        </>
      )}
    </nav>
  );

  return (
    <PageLayout signedInAs={view.person.account} side={<CommunityColumn view={view} />}>
      <Frame title={topic.title} heading="h1" trail={trail}>
        <div className={styles.top}>
          {nav}
          <span className={styles.tools}>
            {topic.authorId !== viewerId && (
              <ReportThis kind="topic" communityId={community.id} id={topic.id} />
            )}
            {mayDelete && (
              <form action={deleteTopic}>
                <input type="hidden" name="tid" value={topic.id} />
                <LinkButton>{t('deleteTopic')}</LinkButton>
              </form>
            )}
          </span>
        </div>
        <CommunityNote note={params.note} />
        <ol className={styles.posts}>
          {posts.map((post) => {
            const author = cardOf.get(post.authorId);
            return (
              <li key={post.id} className={styles.post}>
                <div className={styles.author}>
                  {!post.authorId && <span>{t('anonymous')}</span>}
                  {author && (
                    <>
                      <a href={profileLink(author.userId)}>
                        <PersonPhoto card={author} size="mini" />
                      </a>
                      <span>
                        <a href={profileLink(author.userId)}>{fullName(author)}</a>
                        <ManageIcon view={view} userId={author.userId} name={author.firstName} />
                      </span>
                    </>
                  )}
                </div>
                <div className={styles.body}>
                  <div className={styles.when}>
                    {format.dateTime(post.writtenAt, { dateStyle: 'medium', timeStyle: 'short' })}
                    {post.mayDelete && (
                      <form action={deletePost} className={styles.delete}>
                        <input type="hidden" name="tid" value={topic.id} />
                        <input type="hidden" name="post" value={post.id} />
                        <LinkButton>{t('deletePost')}</LinkButton>
                      </form>
                    )}
                  </div>
                  <FormattedHtml html={post.html} />
                </div>
              </li>
            );
          })}
        </ol>
        {nav}
      </Frame>
      {mayReply && (
        <Frame title={t('reply')}>
          <PostForm topicId={topic.id} anonymous={community.anonymousPosts} />
        </Frame>
      )}
    </PageLayout>
  );
}
