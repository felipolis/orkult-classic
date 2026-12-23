import { MAX_REVIEW_COMMENT } from '@orkult/contracts/app-rules';
import { AppState, type GetAppResponse } from '@orkult/contracts/apps';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { addApp, rateApp } from '@/features/apps/actions.ts';
import { AppLogo } from '@/features/apps/app-logo.tsx';
import { AppsNote } from '@/features/apps/apps-note.tsx';
import star from '@/features/apps/icons/star.png';
import { canvasLink, directoryLink, myAppsLink } from '@/features/apps/links.ts';
import { Stars } from '@/features/apps/stars.tsx';
import { reportLink } from '@/features/moderation/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf, requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { apps } from '@/server/apps.ts';
import { unlessInvalid } from '@/server/connect.ts';
import styles from './app-info.module.css';

type AppInfoPageProps = { searchParams: Promise<{ id?: string; note?: string }> };

const NOTHING: GetAppResponse = { reviews: [], refusal: '' };

async function appOf(viewerId: string, appId: string | undefined): Promise<GetAppResponse> {
  if (!appId) return NOTHING;
  return unlessInvalid(apps().getApp({ viewerId, appId }), NOTHING);
}

export async function generateMetadata({ searchParams }: AppInfoPageProps): Promise<Metadata> {
  const { account } = await requirePerson();
  const { card } = await appOf(account.userId, (await searchParams).id);
  return { title: card?.title ?? (await getTranslations('NotFound'))('title') };
}

/**
 * The page of an app (DG oct/2008): what it does, its ratings and comments, and at the right the
 * two boxes that come checked and "adicionar aplicativo", under what the app may do.
 */
export default async function AppInfoPage({ searchParams }: AppInfoPageProps) {
  const { id, note } = await searchParams;
  const person = await requirePerson();
  const viewerId = person.account.userId;
  const { card, addition, reviews, ownReview, refusal } = await appOf(viewerId, id);
  if (!card) notFound();
  const t = await getTranslations('AppInfo');
  const format = await getFormatter();
  const reviewers = new Map(
    (await cardsOf(reviews.map(({ userId }) => userId))).map((c) => [c.userId, c]),
  );
  const approved = card.state === AppState.APP_STATE_APPROVED;
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={profileLink(viewerId)}>{fullName(person.profile.card)}</a> &gt;{' '}
      <a href={directoryLink()}>{t('directory')}</a> &gt; {card.title}
    </>
  );

  return (
    <PageLayout signedInAs={person.account} side={<PersonColumn owner={person.profile} />}>
      <Frame title={card.title} heading="h1" large trail={trail}>
        <AppsNote note={note} />
        {!approved && (
          <p className={styles.state}>
            {card.state === AppState.APP_STATE_REFUSED
              ? t('refused', { reason: refusal })
              : card.state === AppState.APP_STATE_TAKEN_DOWN
                ? t('takenDown')
                : t('pending')}
          </p>
        )}
        <div className={styles.columns}>
          <div className={styles.about}>
            <div className={styles.head}>
              <AppLogo url={card.thumbnailUrl} />
              <div className={styles.facts}>
                <span className={styles.author}>{t('by', { author: card.author })}</span>
                <span>
                  <Stars tenths={card.rating} />{' '}
                  <span className={styles.count}>{t('ratings', { count: card.ratings })}</span>
                </span>
                <span className={styles.count}>{t('users', { count: card.users })}</span>
              </div>
            </div>
            <p className={styles.description}>{card.description}</p>
            {card.screenshotUrl && (
              // biome-ignore lint/performance/noImgElement: a picture on the app's own site.
              <img
                className={styles.screenshot}
                src={card.screenshotUrl}
                alt={t('screenshot')}
                referrerPolicy="no-referrer"
              />
            )}
          </div>
          <aside className={styles.add}>
            {addition ? (
              <div className={styles.added}>
                <p>{t('added')}</p>
                <p>
                  <a href={canvasLink(card.appId)}>{t('open')}</a> ·{' '}
                  <a href={myAppsLink}>{t('settings')}</a>
                </p>
              </div>
            ) : (
              // Not approved yet, only its developer gets here: they add it to try it.
              card.state !== AppState.APP_STATE_TAKEN_DOWN && (
                <form action={addApp}>
                  <input type="hidden" name="id" value={card.appId} />
                  <p className={styles.consentTitle}>{t('consent.title')}</p>
                  <ul className={styles.consent}>
                    <li>{t('consent.profile')}</li>
                    <li>{t('consent.menu')}</li>
                    <li>{t('consent.box')}</li>
                    <li>{t('consent.updates')}</li>
                  </ul>
                  <p className={styles.private}>{t('consent.never')}</p>
                  <label className={styles.check}>
                    <input type="checkbox" name="onProfile" defaultChecked /> {t('onProfile')}
                  </label>
                  <label className={styles.check}>
                    <input type="checkbox" name="postsUpdates" defaultChecked /> {t('postsUpdates')}
                  </label>
                  <SmallButton>{t('add')}</SmallButton>
                </form>
              )
            )}
            {approved && card.developerId !== viewerId && (
              <p className={styles.report}>
                <a href={reportLink('app', card.appId)}>{t('report')}</a>
              </p>
            )}
          </aside>
        </div>
      </Frame>
      <Frame title={t('reviews')}>
        {addition && card.developerId !== viewerId && (
          <form className={styles.rate} action={rateApp}>
            <input type="hidden" name="id" value={card.appId} />
            <fieldset className={styles.choose}>
              <legend>{ownReview ? t('yourRating') : t('rate')}</legend>
              {[5, 4, 3, 2, 1].map((n) => (
                <label key={n} className={styles.option}>
                  <input
                    type="radio"
                    name="stars"
                    value={n}
                    defaultChecked={ownReview?.stars === n}
                  />
                  <span
                    className={styles.optionStars}
                    role="img"
                    aria-label={t('stars', { count: n })}
                  >
                    {Array.from({ length: n }, (_, i) => (
                      <Image key={i} src={star} width={11} height={11} alt="" />
                    ))}
                  </span>
                </label>
              ))}
            </fieldset>
            <textarea
              className={styles.comment}
              name="comment"
              maxLength={MAX_REVIEW_COMMENT}
              defaultValue={ownReview?.comment}
              placeholder={t('commentHint')}
              aria-label={t('comment')}
            />
            <SmallButton>{t('save')}</SmallButton>
          </form>
        )}
        {reviews.length === 0 ? (
          <p className={styles.none}>{t('noReviews')}</p>
        ) : (
          <ul className={styles.reviews}>
            {reviews.map((review) => {
              const reviewer = reviewers.get(review.userId);
              return (
                <li key={review.userId}>
                  {reviewer && (
                    <a href={profileLink(reviewer.userId)}>
                      <PersonPhoto card={reviewer} size="mini" />
                    </a>
                  )}
                  <div className={styles.review}>
                    <div className={styles.reviewTop}>
                      {reviewer ? (
                        <a href={profileLink(reviewer.userId)}>{fullName(reviewer)}</a>
                      ) : (
                        <span />
                      )}
                      <Stars tenths={review.stars * 10} />
                    </div>
                    <p className={styles.reviewText}>{review.comment}</p>
                    <span className={styles.count}>
                      {format.dateTime(new Date(review.ratedAt), { dateStyle: 'medium' })}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}
