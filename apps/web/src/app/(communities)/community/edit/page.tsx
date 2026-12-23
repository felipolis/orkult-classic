import { Access, ContentPrivacy, SectionMode, Standing } from '@orkult/contracts/communities';
import { ErrorText, Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { deleteCommunity, removeCommunityPhoto } from '@/features/communities/actions.ts';
import { communityView, isOwner } from '@/features/communities/community.ts';
import { CommunityColumn } from '@/features/communities/community-column.tsx';
import {
  type AccessName,
  CommunityForm,
  type SectionName,
} from '@/features/communities/community-form.tsx';
import { communityChoices } from '@/features/communities/community-labels.ts';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { CommunityPhoto } from '@/features/communities/community-photo.tsx';
import { ConfirmForm } from '@/features/communities/confirm-form.tsx';
import { deleteAnonymousPosts } from '@/features/communities/forum/actions.ts';
import { communityLink } from '@/features/communities/links.ts';
import styles from './edit.module.css';

type EditPageProps = { searchParams: Promise<{ cmm?: string; photo?: string; note?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('CommunityForm'))('editTitle') };
}

const ACCESS_NAMES: Record<Access, AccessName> = {
  [Access.ACCESS_UNSPECIFIED]: 'open',
  [Access.ACCESS_OPEN]: 'open',
  [Access.ACCESS_MODERATED]: 'moderated',
  [Access.ACCESS_VALIDATED]: 'validated',
  [Access.UNRECOGNIZED]: 'open',
};

function sectionName(mode: SectionMode | undefined): SectionName {
  if (mode === SectionMode.SECTION_MODE_LEFT_ONLY) return 'left';
  return mode === SectionMode.SECTION_MODE_OFF ? 'off' : 'shown';
}

const PHOTO_ERRORS = ['tooBig', 'notAPhoto', 'notOwner'] as const;

/**
 * "editar comunidade", for the owner and co-owners: the photo and "excluir mensagens anônimas"
 * (Help 16609) are here too, and deleting the community, the owner's alone.
 */
export default async function EditCommunityPage({ searchParams }: EditPageProps) {
  const { cmm, photo, note } = await searchParams;
  const view = await communityView(cmm);
  if (!view || !isOwner(view.standing)) notFound();
  const t = await getTranslations('CommunityForm');
  const choices = await communityChoices();
  const { community } = view;
  const photoError = PHOTO_ERRORS.find((error) => error === photo);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={communityLink(community.id)}>{community.name}</a> &gt; {t('editTitle')}
    </>
  );

  return (
    <PageLayout signedInAs={view.person.account} side={<CommunityColumn view={view} />}>
      <Frame title={t('editTitle')} heading="h1" trail={trail}>
        <CommunityNote note={note} />
        {photoError && (
          <p className={styles.photoError}>
            <ErrorText>{t(`photoErrors.${photoError}`)}</ErrorText>
          </p>
        )}
        <CommunityForm
          fields={{
            id: community.id,
            name: community.name,
            description: community.description,
            category: community.category,
            language: community.language,
            country: community.country,
            access: ACCESS_NAMES[community.access],
            domain: community.emailDomain,
            membersOnly: community.content === ContentPrivacy.CONTENT_PRIVACY_MEMBERS,
            forum: sectionName(community.sections?.forum),
            polls: sectionName(community.sections?.polls),
            events: sectionName(community.sections?.events),
            news: community.news,
            newsKeywords: community.newsKeywords,
            refuseAnonymous: !community.anonymousPosts,
            htmlFormatting: community.htmlFormatting,
            membersMessage: community.membersMessage,
          }}
          {...choices}
          cancel={communityLink(community.id)}
        />
      </Frame>
      {community.photo && (
        <Frame title={t('currentPhoto')}>
          <div className={styles.photo}>
            <CommunityPhoto community={community} size="small" />
            <form action={removeCommunityPhoto}>
              <input type="hidden" name="cmm" value={community.id} />
              <SmallButton>{t('removePhoto')}</SmallButton>
            </form>
          </div>
        </Frame>
      )}
      <Frame title={t('anonymousTitle')}>
        <ConfirmForm action={deleteAnonymousPosts} question={t('anonymousSure')}>
          <input type="hidden" name="cmm" value={community.id} />
          <div className={styles.delete}>
            <p>{t('anonymousWarning')}</p>
            <SmallButton>{t('deleteAnonymous')}</SmallButton>
          </div>
        </ConfirmForm>
      </Frame>
      {view.standing === Standing.STANDING_OWNER && (
        <Frame title={t('deleteTitle')}>
          <form action={deleteCommunity} className={styles.delete}>
            <input type="hidden" name="cmm" value={community.id} />
            <p>{t('deleteWarning')}</p>
            <label>
              <input type="checkbox" name="sure" required /> {t('deleteSure')}
            </label>
            <SmallButton>{t('delete')}</SmallButton>
          </form>
        </Frame>
      )}
    </PageLayout>
  );
}
