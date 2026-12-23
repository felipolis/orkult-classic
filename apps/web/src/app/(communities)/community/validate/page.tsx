import { Access, Standing } from '@orkult/contracts/communities';
import { VALIDATION_LIFETIME_HOURS } from '@orkult/contracts/community-rules';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { communityView } from '@/features/communities/community.ts';
import { CommunityColumn } from '@/features/communities/community-column.tsx';
import { communityLink } from '@/features/communities/links.ts';
import { validate } from '@/features/communities/members/actions.ts';
import { ValidationForm } from '@/features/communities/members/validation-form.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import styles from './validate.module.css';

type ValidatePageProps = {
  searchParams: Promise<{ cmm?: string; t?: string; invalid?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Validation'))('title') };
}

/**
 * Joining a validated community: the address at its domain (?cmm=), then the link of the e-mail
 * (?t=), confirmed with a click so that nothing joins by merely opening it.
 */
export default async function ValidatePage({ searchParams }: ValidatePageProps) {
  const params = await searchParams;
  const t = await getTranslations('Validation');
  if (params.t !== undefined || params.invalid !== undefined) {
    const { account, profile } = await requirePerson();
    return (
      <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
        <Frame title={t('title')} heading="h1">
          {params.t ? (
            <form action={validate} className={styles.confirm}>
              <input type="hidden" name="t" value={params.t} />
              <p>{t('confirm')}</p>
              <SmallButton>{t('join')}</SmallButton>
            </form>
          ) : (
            <p className={styles.invalid}>{t('invalid')}</p>
          )}
        </Frame>
      </PageLayout>
    );
  }

  const view = await communityView(params.cmm);
  if (!view || view.community.access !== Access.ACCESS_VALIDATED) notFound();
  if (view.standing !== Standing.STANDING_OUTSIDE) redirect(communityLink(view.community.id));
  return (
    <PageLayout signedInAs={view.person.account} side={<CommunityColumn view={view} />}>
      <Frame title={t('title')} heading="h1">
        <ValidationForm
          communityId={view.community.id}
          domain={view.community.emailDomain}
          hours={VALIDATION_LIFETIME_HOURS}
        />
      </Frame>
    </PageLayout>
  );
}
