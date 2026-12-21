import '@orkult/ui/castro.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// The pages name the panel only after they know whoever looks is of the staff.
export const metadata: Metadata = {
  title: { default: 'orkult', template: 'orkult - painel - %s' },
  // Nobody outside the staff gets past the first page; search engines are told not to try.
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
