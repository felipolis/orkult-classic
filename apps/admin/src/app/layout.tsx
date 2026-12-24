import '@orkult/ui/castro.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { TimeZoneCookie } from '@/components/time-zone-cookie.tsx';
import { timeZone } from '@/lib/when.ts';

export const metadata: Metadata = {
  title: { default: 'orkult - painel', template: 'orkult - painel - %s' },
  // Nobody outside the staff gets past the login; search engines are told not to try.
  robots: { index: false, follow: false },
};

export default async function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <TimeZoneCookie used={await timeZone()} />
        {children}
      </body>
    </html>
  );
}
