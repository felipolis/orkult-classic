import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/profile/profile.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { getAccount } from '@/features/account/session.ts';
import { getOwnProfile } from '@/features/people/person.ts';
import { createProfile } from '@/features/profile/actions.ts';
import { blankGeneral, getChoices } from '@/features/profile/fields/choices.ts';
import { GeneralForm } from '@/features/profile/fields/general-form.tsx';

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
    <PageLayout signedInAs={account}>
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
