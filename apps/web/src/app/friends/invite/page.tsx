import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../../page/page-layout.tsx';
import { InviteForm } from '../../../people/invite-form.tsx';
import { friendsLink } from '../../../people/links.ts';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('InviteForm'))('title') };
}

/** Many invitations at once, with a message (Help, March 2008). */
export default async function InvitePage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('InviteForm');
  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={friendsLink()}>{t('friends')}</a> &gt;{' '}
            {t('title')}
          </>
        }
      >
        <InviteForm />
      </Frame>
    </PageLayout>
  );
}
