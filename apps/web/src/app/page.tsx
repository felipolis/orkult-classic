import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccount } from '../account/session.ts';
import { LoginPage } from './login/login-page.tsx';

export const metadata: Metadata = { title: { absolute: 'orkult - login' } };

export default async function FirstPage() {
  if (await getAccount()) redirect('/home');
  return <LoginPage />;
}
