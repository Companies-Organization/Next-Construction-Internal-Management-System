import { redirect } from 'next/navigation';
import { homeFor } from '@/server/auth/redirect';
import { getSession } from '@/server/auth/session';

export default async function Home() {
  const session = await getSession();
  redirect(session ? homeFor(session.role) : '/dashboard');
}
