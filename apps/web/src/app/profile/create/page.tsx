import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getAccount } from '../../../account/session.ts';
import { PageLayout } from '../../../page/page-layout.tsx';
import { getOwnProfile } from '../../../people/person.ts';
import { createProfile } from '../../../profile/actions.ts';
import { blankGeneral, getChoices } from '../../../profile/choices.ts';
import { GeneralForm } from '../../../profile/general-form.tsx';
import styles from '../profile.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('CreateProfile');
  return { title: t('title') };
}

/** The first page after confirming the e-mail: nobody goes further without a profile. */
export default async function CreateProfilePage() {
  const account = await getAccount();
  if (!account) redirect('/');
  if (await getOwnProfile(account)) redirect('/home');
  const t = await getTranslations('CreateProfile');

  return (
    <PageLayout signedInAs={account.email}>
      <Frame title={t('title')} heading="h1">
        <p className={styles.intro}>{t('explanation')}</p>
        <GeneralForm
          action={createProfile}
          choices={await getChoices()}
          current={blankGeneral}
          creating
        />
      </Frame>
    </PageLayout>
  );
}
