import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getCompanyProfile } from '@/server/services/company-profile.service';
import { CompanyProfileForm } from './CompanyProfileForm';

export const metadata: Metadata = { title: t.companyProfile.title };

export default async function CompanyProfilePage() {
  await requirePageRole(['ADMIN']);
  const profile = await getCompanyProfile(await getDataSource());
  return (
    <>
      <PageHeader title={t.companyProfile.title} subtitle={t.companyProfile.subtitle} />
      <CompanyProfileForm profile={profile} />
    </>
  );
}
