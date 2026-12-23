import { Relation } from '@orkult/contracts/friends';
import { Frame, LinkButton, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { PageLayout } from '@/components/page-layout.tsx';
import { StepNav } from '@/components/step-nav.tsx';
import { eventOfAlbum } from '@/features/events/event-album.ts';
import { eventLink, eventsLink } from '@/features/events/links.ts';
import { reportLink } from '@/features/moderation/links.ts';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import { pastWarning, UnsafeWarning, WARNED } from '@/features/moderation/unsafe-warning.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import {
  deletePhoto,
  editPhoto,
  movePhoto,
  removeComment,
  removeTag,
} from '@/features/photos/actions.ts';
import { albumTitleOf } from '@/features/photos/albums/album-title.ts';
import { choosableOf } from '@/features/photos/choosable.ts';
import { CommentForm } from '@/features/photos/comment-form.tsx';
import { albumLink, olderCommentsLink, photoLink, photosLink } from '@/features/photos/links.ts';
import { TaggedPhoto } from '@/features/photos/tagged-photo.tsx';
import { ownerSeenBy, whoViews } from '@/features/photos/viewing.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import styles from './photo.module.css';

type PhotoPageProps = {
  searchParams: Promise<{
    pid?: string;
    k?: string;
    edit?: string;
    before?: string;
    [WARNED]?: string;
  }>;
};

async function photoOf({ pid, k, before }: { pid?: string; k?: string; before?: string }) {
  const { person, viewerId, shareKey } = await whoViews(k);
  const answer = await unlessInvalid(
    media().getPhoto({ photoId: pid ?? '', viewerId, shareKey, commentsBefore: before }),
    undefined,
  );
  return { person, viewerId, shareKey, answer };
}

export async function generateMetadata({ searchParams }: PhotoPageProps): Promise<Metadata> {
  const { answer } = await photoOf(await searchParams);
  const album = answer?.album;
  return {
    title: album ? await albumTitleOf(album) : (await getTranslations('NotFound'))('title'),
  };
}

/**
 * A photo of an album: "foto 2 de 5" with the one before and after, the people tagged on it,
 * its caption and its comments (mai/2008). The owner and their friends tag, and whoever the
 * owner lets comment in the privacy tab comments (friends, until they choose); whoever
 * is tagged, whoever tagged them and the owner may take a tag away (jun/2008). In the album of
 * an event, the owner of the event also takes any photo away, and only they choose its cover and
 * order.
 */
export default async function PhotoPage({ searchParams }: PhotoPageProps) {
  const params = await searchParams;
  const { person, viewerId, shareKey, answer } = await photoOf(params);
  const photo = answer?.photo;
  const album = answer?.album;
  if (!answer || !photo || !album) notFound();
  if (params[WARNED] !== '1' && (await hidesUnsafe(photo.unsafe, photo.ownerId))) {
    const onward = pastWarning('/photo', { pid: params.pid, k: params.k });
    return <UnsafeWarning kind="photo" viewer={person} onward={onward} />;
  }
  const t = await getTranslations('Photo');
  const title = await albumTitleOf(album);
  const format = await getFormatter();
  const own = viewerId === photo.ownerId;
  const holdsAlbum = viewerId === album.ownerId;
  const event = await eventOfAlbum(album, viewerId);
  const removes = own || (event !== undefined && holdsAlbum);
  const side = person && (await ownerSeenBy(person, photo.ownerId));
  const close = own || side?.relation?.relation === Relation.RELATION_FRIEND;
  const people = await cardsOf([
    ...new Set([
      photo.ownerId,
      ...answer.tags.map(({ personId }) => personId),
      ...answer.comments.map(({ authorId }) => authorId),
    ]),
  ]);
  const cardOf = new Map(people.map((card) => [card.userId, card]));
  const ownerCard = cardOf.get(photo.ownerId);
  const taggable = close && viewerId ? await choosableOf(viewerId) : undefined;
  const editing = own && params.edit === '1';
  const tags = answer.tags.flatMap((tag) => {
    const card = cardOf.get(tag.personId);
    return card && tag.area ? [{ ...tag, area: tag.area, name: fullName(card) }] : [];
  });
  const oldest = answer.comments.at(-1);
  const trail = event ? (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={eventsLink()}>{t('events')}</a> &gt;{' '}
      <a href={eventLink(event.id)}>{event.title}</a> &gt; <a href={albumLink(album.id)}>{title}</a>
    </>
  ) : (
    <>
      {person && (
        <>
          <a href="/home">{t('home')}</a> &gt;{' '}
        </>
      )}
      {!own && ownerCard && person && (
        <>
          <a href={profileLink(ownerCard.userId)}>{fullName(ownerCard)}</a> &gt;{' '}
        </>
      )}
      {person && (
        <>
          <a href={photosLink(own ? undefined : photo.ownerId)}>{t('albums')}</a> &gt;{' '}
        </>
      )}
      <a href={albumLink(album.id, shareKey)}>{title}</a>
    </>
  );

  return (
    <PageLayout
      signedInAs={person?.account}
      side={side && <PersonColumn owner={side.owner} relation={side.relation} />}
    >
      <Frame title={title} heading="h1" large trail={trail}>
        <nav className={styles.steps} aria-label={t('steps')}>
          {answer.previousId ? (
            <a href={photoLink(answer.previousId, shareKey)}>« {t('previous')}</a>
          ) : (
            <span>« {t('previous')}</span>
          )}
          <span className={styles.position}>
            {t('position', { position: answer.position, count: album.photoCount })}
          </span>
          {answer.nextId ? (
            <a href={photoLink(answer.nextId, shareKey)}>{t('next')} »</a>
          ) : (
            <span>{t('next')} »</span>
          )}
        </nav>
        <TaggedPhoto
          photoId={photo.id}
          large={photo.files?.large ?? ''}
          width={photo.width}
          height={photo.height}
          alt={photo.caption || title}
          tags={tags.map(({ personId, name, area }) => ({ personId, name, area }))}
          friends={taggable?.cards.map((card) => ({ id: card.userId, name: fullName(card) }))}
          self={viewerId}
        />
        {photo.caption && <p className={styles.caption}>{photo.caption}</p>}
        {person && !own && (
          <p className={styles.report}>
            <a href={reportLink('photo', photo.id)}>{t('report')}</a>
          </p>
        )}
        {tags.length > 0 && (
          <div className={styles.inPhoto}>
            <b>{t('inThisPhoto')}</b>{' '}
            <ul>
              {tags.map((tag) => (
                <li key={tag.personId}>
                  {person ? <a href={profileLink(tag.personId)}>{tag.name}</a> : tag.name}
                  {viewerId && [tag.personId, tag.taggerId, photo.ownerId].includes(viewerId) && (
                    <form action={removeTag}>
                      <input type="hidden" name="pid" value={photo.id} />
                      <input type="hidden" name="person" value={tag.personId} />
                      <LinkButton>({t('removeTag')})</LinkButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {removes &&
          (editing ? (
            <div className={styles.edit}>
              <form className={styles.editRows} action={editPhoto}>
                <input type="hidden" name="pid" value={photo.id} />
                <label htmlFor="caption">{t('caption')}</label>
                <input id="caption" name="caption" defaultValue={photo.caption} maxLength={300} />
                {holdsAlbum && (
                  <>
                    <span />
                    <label className={styles.check}>
                      <input type="checkbox" name="cover" /> {t('useAsCover')}
                    </label>
                  </>
                )}
                <span />
                <div className={styles.buttons}>
                  <SmallButton>{t('save')}</SmallButton>
                  <SmallButtonLink href={photoLink(photo.id)}>{t('cancel')}</SmallButtonLink>
                </div>
              </form>
              {holdsAlbum && (
                <form className={styles.editRows} action={movePhoto}>
                  <input type="hidden" name="pid" value={photo.id} />
                  <input type="hidden" name="aid" value={album.id} />
                  <label htmlFor="to">{t('moveTo')}</label>
                  <div className={styles.buttons}>
                    <input
                      id="to"
                      name="to"
                      type="number"
                      min={1}
                      max={album.photoCount}
                      defaultValue={answer.position}
                    />
                    <SmallButton>{t('move')}</SmallButton>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className={styles.buttons}>
              {own && (
                <SmallButtonLink href={`${photoLink(photo.id)}&edit=1`}>
                  {t('edit')}
                </SmallButtonLink>
              )}
              <form action={deletePhoto}>
                <input type="hidden" name="pid" value={photo.id} />
                <input type="hidden" name="aid" value={album.id} />
                <SmallButton>{t('delete')}</SmallButton>
              </form>
            </div>
          ))}
      </Frame>
      <Frame title={`${t('comments')} (${answer.commentTotal})`}>
        {answer.comments.length === 0 ? (
          <p className={styles.none}>{t('noComments')}</p>
        ) : (
          <ul className={styles.comments}>
            {answer.comments.map((comment) => {
              const card = cardOf.get(comment.authorId);
              return (
                <li key={comment.id}>
                  {card && <PersonPhoto card={card} size="mini" />}
                  <div>
                    <p className={styles.author}>
                      {card && person ? (
                        <a href={profileLink(card.userId)}>{fullName(card)}</a>
                      ) : (
                        card && fullName(card)
                      )}
                      :{' '}
                      <span className={styles.when}>
                        {format.dateTime(comment.writtenAt, {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </p>
                    {/* Mídia made it from styles and smileys alone, never from typed HTML. */}
                    <FormattedHtml html={comment.html} />
                  </div>
                  {viewerId && (viewerId === comment.authorId || own) && (
                    <form action={removeComment}>
                      <input type="hidden" name="pid" value={photo.id} />
                      <input type="hidden" name="id" value={comment.id} />
                      <LinkButton>{t('removeComment')}</LinkButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {(params.before || answer.olderComments) && (
          <StepNav
            label={t('commentPages')}
            steps={[
              {
                text: `« ${t('newest')}`,
                to: params.before ? photoLink(photo.id, shareKey) : false,
              },
              {
                text: `${t('older')} »`,
                to:
                  answer.olderComments && oldest
                    ? olderCommentsLink(photo.id, oldest.id, shareKey)
                    : false,
              },
            ]}
          />
        )}
        {answer.mayComment && <CommentForm photoId={photo.id} />}
      </Frame>
    </PageLayout>
  );
}
