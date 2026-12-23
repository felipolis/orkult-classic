import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { fullName } from '@/features/people/names.ts';
import { cardsOf, requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { revokeShare } from '@/features/photos/actions.ts';
import { albumTitleOf, editable } from '@/features/photos/albums/album-title.ts';
import { audienceName } from '@/features/photos/albums/audience.ts';
import { ShareForm } from '@/features/photos/albums/share-form.tsx';
import { albumLink, editAlbumLink, photosLink } from '@/features/photos/links.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import styles from './share.module.css';

type ShareAlbumPageProps = { searchParams: Promise<{ aid?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('ShareAlbum'))('pageTitle') };
}

/**
 * "compartilhar álbum" (dez/2008): with whom the album is shared now, friends and contacts, and
 * the e-mail that gives a contact without Orkult a link of their own. A link stops working when
 * its contact is removed.
 */
export default async function ShareAlbumPage({ searchParams }: ShareAlbumPageProps) {
  const { aid = '' } = await searchParams;
  const { account, profile } = await requirePerson();
  const ownerId = account.userId;
  const [{ album }, { shares }] = await Promise.all([
    unlessInvalid(media().getAlbum({ albumId: aid, viewerId: ownerId }), { album: undefined }),
    unlessInvalid(media().listShares({ ownerId, albumId: aid }), { shares: [] }),
  ]);
  if (!album || album.ownerId !== ownerId) notFound();
  const t = await getTranslations('ShareAlbum');
  const title = await albumTitleOf(album);
  const format = await getFormatter();
  const audience = audienceName(album.audience);
  const chosen = audience === 'chosen' ? await cardsOf(album.chosenIds) : [];
  const me = fullName(profile.card);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={photosLink()}>{t('albums')}</a> &gt;{' '}
      <a href={albumLink(album.id)}>{title}</a> &gt; {t('pageTitle')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title', { album: title })} heading="h1" large trail={trail}>
        <div className={styles.columns}>
          <section>
            <h2 className={styles.heading}>{t('invite')}</h2>
            <ShareForm
              albumId={album.id}
              from={`${me} <${account.email}>`}
              greeting={t('greeting', { name: profile.card.firstName })}
            />
            <p className={styles.note}>{t('note')}</p>
          </section>
          <section className={styles.now}>
            <h2 className={styles.heading}>{t('sharedNow')}</h2>
            <h3>{t('friends')}</h3>
            {audience === 'chosen' ? (
              <ul className={styles.chips}>
                {chosen.map((card) => (
                  <li key={card.userId}>{fullName(card)}</li>
                ))}
              </ul>
            ) : (
              <p>{t(`audience.${audience}`)}</p>
            )}
            {editable(album) && <a href={editAlbumLink(album.id)}>{t('change')}</a>}
            <h3>{t('contacts')}</h3>
            {shares.length === 0 ? (
              <p className={styles.none}>{t('nobody')}</p>
            ) : (
              <ul className={styles.contacts}>
                {shares.map((share) => (
                  <li key={share.id}>
                    <span>
                      {share.address}{' '}
                      <span className={styles.when}>
                        {format.dateTime(share.sharedAt, { dateStyle: 'short' })}
                      </span>
                    </span>
                    <form action={revokeShare}>
                      <input type="hidden" name="id" value={share.id} />
                      <input type="hidden" name="aid" value={album.id} />
                      <LinkButton aria-label={t('revoke', { address: share.address })}>
                        {t('revokeShort')}
                      </LinkButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </Frame>
    </PageLayout>
  );
}
