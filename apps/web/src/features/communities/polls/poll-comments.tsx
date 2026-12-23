import type { Poll } from '@orkult/contracts/communities';
import { POLL_COMMENTS_PER_PAGE } from '@orkult/contracts/community-rules';
import { Frame, LinkButton } from '@orkult/ui';
import { getFormatter, getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { PageNav } from '@/components/page-nav.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';
import type { CommunityView } from '../community.ts';
import { pollLink } from '../links.ts';
import { ManageIcon } from '../manage-icon.tsx';
import { deletePollComment } from './actions.ts';
import { PollCommentForm } from './poll-comment-form.tsx';
import styles from './poll-comments.module.css';

type PollCommentsProps = { poll: Poll; view: CommunityView; page: number; mayComment: boolean };

/**
 * What members say of a poll, voted or not (Help 60500, 2008), and beside a comment the vote of
 * whoever let the others see it.
 */
export async function PollComments({ poll, view, page, mayComment }: PollCommentsProps) {
  const t = await getTranslations('PollComments');
  const format = await getFormatter();
  const { comments, total } = await communities().listPollComments({
    pollId: poll.id,
    viewerId: view.person.account.userId,
    page,
  });
  if (total === 0 && !mayComment) return null;
  const cards = await cardsOf([...new Set(comments.map(({ authorId }) => authorId))]);
  const cardOf = new Map(cards.map((card) => [card.userId, card]));

  return (
    <Frame title={t('title')}>
      <PageNav
        page={page}
        total={total}
        perPage={POLL_COMMENTS_PER_PAGE}
        link={(to) => pollLink(poll.id, to)}
      />
      <ul className={styles.comments}>
        {comments.map((comment) => {
          const author = cardOf.get(comment.authorId);
          const choices = comment.voted.flatMap((index) => poll.options[index]?.text ?? []);
          return (
            <li key={comment.id}>
              {author && (
                <a href={profileLink(author.userId)}>
                  <PersonPhoto card={author} size="mini" />
                </a>
              )}
              <div className={styles.body}>
                {author && (
                  <span>
                    <a href={profileLink(author.userId)}>{fullName(author)}</a>
                    <ManageIcon view={view} userId={author.userId} name={author.firstName} />
                  </span>
                )}
                {choices.length > 0 && (
                  <span className={styles.voted}>
                    {t('voted', { options: format.list(choices) })}
                  </span>
                )}
                <FormattedHtml html={comment.html} />
              </div>
              <div className={styles.side}>
                {format.dateTime(comment.writtenAt, { dateStyle: 'short', timeStyle: 'short' })}
                {comment.mayDelete && (
                  <form action={deletePollComment}>
                    <input type="hidden" name="pid" value={poll.id} />
                    <input type="hidden" name="comment" value={comment.id} />
                    <LinkButton>{t('delete')}</LinkButton>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {mayComment && <PollCommentForm pollId={poll.id} />}
    </Frame>
  );
}
