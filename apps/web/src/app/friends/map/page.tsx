import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../../page/page-layout.tsx';
import { FriendsMap } from '../../../people/friends-map.tsx';
import { FriendsTabs } from '../../../people/friends-tabs.tsx';
import { friendsLink } from '../../../people/links.ts';
import { fullName } from '../../../people/names.ts';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { profiles } from '../../../server/profiles.ts';
import { readSettings } from '../../../server/settings.ts';
import styles from '../friends.module.css';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('FriendsMap'))('title') };
}

/** Where one's friends live. Only one's own, as in 2008. */
export default async function FriendsMapPage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('FriendsMap');
  const { friends } = await profiles().friendsMap({ viewerId: account.userId });
  const onMap = friends.flatMap(({ card, point }) =>
    card
      ? [
          {
            userId: card.userId,
            name: fullName(card),
            photo: <PersonPhoto card={card} size="mini" />,
            point,
          },
        ]
      : [],
  );

  return (
    <PageLayout signedInAs={account} tab="friends" side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('title')}
        heading="h1"
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={friendsLink()}>{t('friends')}</a> &gt;{' '}
            {t('title')}
          </>
        }
      >
        <FriendsTabs current="map" />
        {onMap.length === 0 ? (
          <p className={styles.empty}>{t('none')}</p>
        ) : (
          <div className={styles.underTabs}>
            <FriendsMap friends={onMap} tiles={readSettings().MAP_TILES_URL} />
          </div>
        )}
      </Frame>
    </PageLayout>
  );
}
