import { TABS, type Tab } from '@orkult/contracts/profile-fields';
import { FormRows, Frame, LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../../page/page-layout.tsx';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { removePhoto, updateFields, updateGeneral } from '../../../profile/actions.ts';
import { getChoices } from '../../../profile/choices.ts';
import { FieldInputs } from '../../../profile/field-inputs.tsx';
import { GeneralForm } from '../../../profile/general-form.tsx';
import { PhotoForm } from '../../../profile/photo-form.tsx';
import styles from '../profile.module.css';

type EditProfilePageProps = { searchParams: Promise<{ tab?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('EditProfile');
  return { title: t('title') };
}

/** "Editar perfil": geral, social, contato, profissional and pessoal, and the photo. */
export default async function EditProfilePage({ searchParams }: EditProfilePageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('EditProfile');
  const asked = (await searchParams).tab;
  const tab: Tab = TABS.find((each) => each === asked) ?? 'general';
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href="/profile">{t('profile')}</a> &gt; {t('title')}
    </>
  );
  const inputs = <FieldInputs tab={tab} current={profile.fields} keys={profile.ownKeys} />;

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <nav className={styles.tabs} aria-label={t('tabs')}>
          {TABS.map((each) =>
            each === tab ? (
              <span key={each} className={styles.tab} aria-current="page">
                {t(`tab.${each}`)}
              </span>
            ) : (
              <a
                key={each}
                className={styles.otherTab}
                href={each === 'general' ? '/profile/edit' : `/profile/edit?tab=${each}`}
              >
                {t(`tab.${each}`)}
              </a>
            ),
          )}
        </nav>
        {tab === 'general' ? (
          <GeneralForm
            action={updateGeneral}
            choices={await getChoices()}
            current={profile.own ?? {}}
          >
            {inputs}
          </GeneralForm>
        ) : (
          <form action={updateFields}>
            <input type="hidden" name="tab" value={tab} />
            {tab === 'personal' && <p className={styles.tabNote}>{t('personalNote')}</p>}
            <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>{inputs}</FormRows>
          </form>
        )}
      </Frame>
      {tab === 'general' && (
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
      )}
    </PageLayout>
  );
}
