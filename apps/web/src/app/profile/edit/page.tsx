import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../../page/page-layout.tsx';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { removePhoto, updateGeneral } from '../../../profile/actions.ts';
import { getChoices } from '../../../profile/choices.ts';
import { GeneralForm } from '../../../profile/general-form.tsx';
import { PhotoForm } from '../../../profile/photo-form.tsx';
import styles from '../profile.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('EditProfile');
  return { title: t('title') };
}

/** "Editar perfil": the general tab and the photo. The other tabs come with their stages. */
export default async function EditProfilePage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('EditProfile');
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href="/profile">{t('profile')}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <div className={styles.tabs}>
          <span className={styles.tab} aria-current="page">
            {t('general')}
          </span>
        </div>
        <GeneralForm
          action={updateGeneral}
          choices={await getChoices()}
          current={profile.own ?? {}}
        />
      </Frame>
      <Frame title={t('photo')}>
        <div className={styles.photoBox}>
          <PersonPhoto card={profile.card} size="large" />
          <div className={styles.photoActions}>
            <PhotoForm />
            {profile.card.photo && (
              <form action={removePhoto}>
                <LinkButton>{t('removePhoto')}</LinkButton>
              </form>
            )}
          </div>
        </div>
      </Frame>
    </PageLayout>
  );
}
