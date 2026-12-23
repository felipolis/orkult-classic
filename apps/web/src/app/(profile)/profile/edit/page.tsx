import { TABS, type Tab } from '@orkult/contracts/profile-fields';
import { FormRows, Frame, LinkButton, SmallButton, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/profile/profile.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { ContactEmail } from '@/features/account/contact-email.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { removePhoto, updateFields, updateGeneral } from '@/features/profile/actions.ts';
import { getChoices } from '@/features/profile/fields/choices.ts';
import { FieldInputs } from '@/features/profile/fields/field-inputs.tsx';
import { GeneralForm } from '@/features/profile/fields/general-form.tsx';
import { PhotoForm } from '@/features/profile/photo/photo-form.tsx';

type EditProfilePageProps = { searchParams: Promise<{ tab?: string; email?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('EditProfile');
  return { title: t('title') };
}

/** "Editar perfil": geral, social, contato, profissional and pessoal, and the photo. */
export default async function EditProfilePage({ searchParams }: EditProfilePageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('EditProfile');
  const { tab: asked, email } = await searchParams;
  const tab: Tab = TABS.find((each) => each === asked) ?? 'general';
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href="/profile">{t('profile')}</a> &gt; {t('title')}
    </>
  );
  const inputs = <FieldInputs tab={tab} current={profile.fields} keys={profile.ownKeys} />;

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <Tabs
          label={t('tabs')}
          current={tab}
          tabs={TABS.map((each) => ({
            key: each,
            label: t(`tab.${each}`),
            href: each === 'general' ? '/profile/edit' : `/profile/edit?tab=${each}`,
          }))}
        />
        {tab === 'general' ? (
          <GeneralForm
            action={updateGeneral}
            choices={await getChoices()}
            current={profile.own ?? {}}
          >
            {inputs}
          </GeneralForm>
        ) : (
          <>
            {tab === 'contact' && (
              <ContactEmail
                address={account.contactEmail}
                pending={account.pendingContactEmail}
                editing={email === 'edit'}
              />
            )}
            <form action={updateFields}>
              <input type="hidden" name="tab" value={tab} />
              {tab === 'personal' && <p className={styles.tabNote}>{t('personalNote')}</p>}
              <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>{inputs}</FormRows>
            </form>
          </>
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
