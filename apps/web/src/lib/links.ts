import type { PageLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { developersLink } from '@/features/apps/links.ts';

export const signUpLink = '/join';

/** The footer of 2008, up to the language; "Ajuda" comes after it. */
export function useFooterLinks(): PageLink[] {
  const t = useTranslations('Links');
  const [about, ...others] = useAboutLinks();
  return [
    ...(about ? [about] : []),
    { label: t('open'), href: '/' },
    { label: t('blog'), href: '/blog' },
    { label: t('developers'), href: developersLink() },
    ...others,
  ];
}

/** Pages anyone can read about the site itself. */
export function useAboutLinks(): PageLink[] {
  const t = useTranslations('Links');
  return [
    { label: t('about'), href: '/about' },
    { label: t('safety'), href: '/safety' },
    { label: t('privacy'), href: '/privacy' },
    { label: t('terms'), href: '/terms' },
  ];
}
