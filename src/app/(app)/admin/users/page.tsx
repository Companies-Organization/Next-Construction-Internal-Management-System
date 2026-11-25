import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { UsersTable } from './UsersTable';

export const metadata: Metadata = { title: t.users.title };

export default async function UsersPage() {
  const me = await requirePageRole(['ADMIN']);
  return <UsersTable currentUserId={me.id} />;
}
