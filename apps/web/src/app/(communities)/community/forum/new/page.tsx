import { SectionMode } from '@orkult/contracts/communities';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityView, isMember } from '@/features/communities/community.ts';
import { PostForm } from '@/features/communities/forum/post-form.tsx';
import { forumLink } from '@/features/communities/links.ts';
import { SectionPage } from '@/features/communities/section-page.tsx';

type NewTopicPageProps = { searchParams: Promise<{ cmm?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Forum'))('newTopic') };
}

/** "criar tópico": for members, while the forum is on. */
export default async function NewTopicPage({ searchParams }: NewTopicPageProps) {
  const view = await communityView((await searchParams).cmm);
  if (
    !view ||
    !isMember(view.standing) ||
    view.community.sections?.forum === SectionMode.SECTION_MODE_OFF
  ) {
    notFound();
  }
  const t = await getTranslations('Forum');
  const back = forumLink(view.community.id);
  return (
    <SectionPage
      view={view}
      title={t('newTopic')}
      steps={
        <>
          <a href={back}>{t('title')}</a> &gt; {t('newTopic')}
        </>
      }
    >
      <PostForm
        communityId={view.community.id}
        cancel={back}
        anonymous={view.community.anonymousPosts}
      />
    </SectionPage>
  );
}
