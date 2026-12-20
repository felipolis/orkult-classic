import { Access, ContentPrivacy, SectionMode, Standing } from '@orkult/contracts/communities';
import { ErrorText, Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { deleteCommunity, removeCommunityPhoto } from '../../../communities/actions.ts';
import { communityView } from '../../../communities/community.ts';
import { CommunityColumn } from '../../../communities/community-column.tsx';
import {
  type AccessName,
  CommunityForm,
  type SectionName,
} from '../../../communities/community-form.tsx';
import { communityChoices } from '../../../communities/community-labels.ts';
import { CommunityPhoto } from '../../../communities/community-photo.tsx';
import { communityLink } from '../../../communities/links.ts';
import { PageLayout } from '../../../page/page-layout.tsx';
import styles from './edit.module.css';

type EditPageProps = { searchParams: Promise<{ cmm?: string; photo?: string }> };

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

/** "editar comunidade": the owner's alone; the photo and deleting the community are here too. */
export default async function EditCommunityPage({ searchParams }: EditPageProps) {
  const { cmm, photo } = await searchParams;
  const view = await communityView(cmm);
  if (!view || view.standing !== Standing.STANDING_OWNER) notFound();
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
    <PageLayout signedInAs={view.person.account.email} side={<CommunityColumn view={view} />}>
      <Frame title={t('editTitle')} heading="h1" trail={trail}>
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
            membersMessage: community.membersMessage,
          }}
          {...choices}
          cancel={communityLink(community.id)}
        />
      </Frame>
      {community.photo && (
        <Frame title={t('currentPhoto')}>
          <div className={styles.photo}>
            <CommunityPhoto photo={community.photo} name={community.name} size="small" />
            <form action={removeCommunityPhoto}>
              <input type="hidden" name="cmm" value={community.id} />
              <SmallButton>{t('removePhoto')}</SmallButton>
            </form>
          </div>
        </Frame>
      )}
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
    </PageLayout>
  );
}
