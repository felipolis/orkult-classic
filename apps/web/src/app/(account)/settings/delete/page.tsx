import { ErrorText, FormRow, FormRows, Frame, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { SitePage } from '@/components/site-page.tsx';
import { getAccount } from '@/features/account/session.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { deleteAccount } from '@/features/settings/actions.ts';
import styles from '@/features/settings/delete-account.module.css';
import { settingsLink } from '@/features/settings/links.ts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('DeleteAccount');
  return { title: t('title') };
}

const ERRORS = { senha: 'wrongPassword', tentativas: 'tooManyAttempts' } as const;

type DeletePageProps = { searchParams: Promise<{ done?: string; erro?: string }> };

/**
 * "excluir minha conta do orkult" (Help, 2008): the password again, then nothing comes back.
 * After it, a page for nobody signed in says it was done.
 */
export default async function DeleteAccountPage({ searchParams }: DeletePageProps) {
  const t = await getTranslations('DeleteAccount');
  const { done, erro } = await searchParams;
  if (done !== undefined && !(await getAccount())) {
    return (
      <SitePage title={t('doneTitle')}>
        <p className={styles.text}>{t('done')}</p>
        <p className={styles.text}>{t('dontLogIn')}</p>
      </SitePage>
    );
  }
  const { account, profile } = await requirePerson();
  const error = erro === 'senha' || erro === 'tentativas' ? ERRORS[erro] : undefined;

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            <a href={settingsLink('general')}>{t('settings')}</a> &gt; {t('title')}
          </>
        }
      >
        <div className={styles.warning}>
          <p>{t('whatGoes')}</p>
          <p>{t('noWayBack')}</p>
          <p>{t('dontLogIn')}</p>
        </div>
        {error && <ErrorText>{t(error)}</ErrorText>}
        <form action={deleteAccount}>
          <FormRows
            buttons={
              <>
                <SmallButton>{t('submit')}</SmallButton>
                <SmallButtonLink href={settingsLink('general')}>{t('cancel')}</SmallButtonLink>
              </>
            }
          >
            <FormRow
              name="password"
              type="password"
              label={t('password')}
              hint={t('passwordHint')}
              autoComplete="current-password"
              required
            />
          </FormRows>
        </form>
      </Frame>
    </PageLayout>
  );
}
