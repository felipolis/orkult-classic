import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { CommunityForm } from '@/features/communities/community-form.tsx';
import { communityChoices } from '@/features/communities/community-labels.ts';
import { communitiesLink } from '@/features/communities/links.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('CommunityForm'))('createTitle') };
}

/** "Comunidades > Criar" (set/2008): a new community, open, with every section on its page. */
export default async function CreateCommunityPage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('CommunityForm');
  const [choices, locale] = await Promise.all([communityChoices(), getLocale()]);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={communitiesLink()}>{t('communities')}</a> &gt;{' '}
      {t('createTitle')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('createTitle')} heading="h1" trail={trail}>
        <CommunityForm
          fields={{
            name: '',
            description: '',
            category: '',
            // The site's language, as the list writes it: "en" is "en-US".
            language: locale === 'en' ? 'en-US' : locale,
            country: profile.country ?? '',
            access: 'open',
            domain: '',
            membersOnly: false,
            forum: 'shown',
            polls: 'shown',
            events: 'shown',
            news: false,
            newsKeywords: '',
            refuseAnonymous: false,
            htmlFormatting: false,
            membersMessage: false,
          }}
          {...choices}
          cancel={communitiesLink()}
        />
      </Frame>
    </PageLayout>
  );
}
