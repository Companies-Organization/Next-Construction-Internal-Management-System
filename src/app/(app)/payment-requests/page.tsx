import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { PaymentRequestsTable } from './PaymentRequestsTable';

export const metadata: Metadata = { title: t.paymentRequests.title };

export default async function PaymentRequestsPage() {
  await requirePageRole(['ADMIN']);
  return <PaymentRequestsTable />;
}
