import type { PageLink } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';

export const signUpLink = '/join';

/** Pages anyone can read, shown in the footer before signing in. */
export async function getAboutLinks(): Promise<PageLink[]> {
  const t = await getTranslations('Links');
  return [
    { label: t('about'), href: '/about' },
    { label: t('safety'), href: '/safety' },
    { label: t('privacy'), href: '/privacy' },
    { label: t('terms'), href: '/terms' },
  ];
}
