import '@orkult/ui/castro.css';
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LinkWarning } from '@/components/link-warning.tsx';
import { TimeZoneCookie } from '@/i18n/time-zone-cookie.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Site');
  return {
    title: { default: 'orkult', template: 'orkult - %s' },
    description: t('description'),
  };
}

export default async function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang={await getLocale()}>
      <body>
        <NextIntlClientProvider>
          {children}
          <LinkWarning />
          <TimeZoneCookie />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
