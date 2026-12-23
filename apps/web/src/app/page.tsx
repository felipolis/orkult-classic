import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginPage } from '@/features/account/login/login-page.tsx';
import { getAccount } from '@/features/account/session.ts';

export const metadata: Metadata = { title: { absolute: 'orkult - login' } };

export default async function FirstPage() {
  if (await getAccount()) redirect('/home');
  return <LoginPage />;
}
