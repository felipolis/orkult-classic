import type { PageLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';

export const signUpLink = '/join';

/** Pages anyone can read, shown in the footer. */
export function useAboutLinks(): PageLink[] {
  const t = useTranslations('Links');
  return [
    { label: t('about'), href: '/about' },
    { label: t('safety'), href: '/safety' },
    { label: t('privacy'), href: '/privacy' },
    { label: t('terms'), href: '/terms' },
  ];
}
