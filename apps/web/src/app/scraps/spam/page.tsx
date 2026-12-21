import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FormattedHtml } from '../../../formatting/formatted-html.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { deleteSpam } from '../../../scraps/actions.ts';
import { scrapsLink } from '../../../scraps/links.ts';
import { ScrapTime } from '../../../scraps/scrap-time.tsx';
import { viewsOf } from '../../../scraps/scrap-view.ts';
import { scraps } from '../../../server/scraps.ts';
import styles from './spam.module.css';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Spam'))('title') };
}

/**
 * The folder "spam" of one's own scrapbook: what "denunciar spam" took away, kept 30 days so a
 * mistake can be seen, then gone [the folder is inferred from the removal the Help describes].
 */
export default async function SpamPage() {
  const person = await requirePerson();
  const t = await getTranslations('Spam');
  const viewerId = person.account.userId;
  const { scraps: found } = await scraps().listSpam({ ownerId: viewerId });
  const views = await viewsOf(found, viewerId);

  return (
    <PageLayout signedInAs={person.account.email} side={<PersonColumn owner={person.profile} />}>
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={scrapsLink()}>{t('scraps')}</a> &gt;{' '}
            {t('title')}
          </>
        }
      >
        <p className={styles.about}>{t('about')}</p>
        {views.length === 0 ? (
          <p className={styles.empty}>{t('empty')}</p>
        ) : (
          <form action={deleteSpam}>
            <ul className={styles.list}>
              {views.map((scrap) => {
                const name = fullName(scrap.author);
                return (
                  <li key={scrap.id} className={styles.scrap}>
                    <input
                      type="checkbox"
                      name="scrap"
                      value={scrap.id}
                      aria-label={t('selectOne', { name })}
                    />
                    <a href={profileLink(scrap.author.userId)}>
                      <PersonPhoto card={scrap.author} size="mini" />
                    </a>
                    <div className={styles.body}>
                      <a className={styles.name} href={profileLink(scrap.author.userId)}>
                        {name}
                      </a>
                      :
                      <FormattedHtml html={scrap.html} />
                    </div>
                    <ScrapTime sentAt={scrap.sentAt} />
                  </li>
                );
              })}
            </ul>
            <div className={styles.buttons}>
              <SmallButton>{t('delete')}</SmallButton>
            </div>
          </form>
        )}
      </Frame>
    </PageLayout>
  );
}
