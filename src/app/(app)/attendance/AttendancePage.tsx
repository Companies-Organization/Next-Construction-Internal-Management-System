'use client';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SiteAttendance } from '@/components/attendance/SiteAttendance';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';

const P = t.workforce.page;

/** Daily attendance for any running site — the page supervisors will use most. */
export function AttendancePage({
  sites,
  initialSiteId,
}: {
  sites: { value: string; label: string }[];
  initialSiteId: string | null;
}) {
  const router = useRouter();
  const [siteId, setSiteId] = useState(initialSiteId);
  const site = sites.find((s) => s.value === siteId) ?? null;
  return (
    <>
      <PageHeader title={P.title} subtitle={P.subtitle} />
      {sites.length === 0 ? (
        <Alert severity="info">{P.noSites}</Alert>
      ) : (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Autocomplete
            options={sites}
            value={site}
            onChange={(_e, v) => {
              setSiteId(v?.value ?? null);
              router.replace(v ? `/attendance?siteId=${v.value}` : '/attendance');
            }}
            isOptionEqualToValue={(o, v) => o.value === v.value}
            renderInput={(params) => (
              <TextField {...params} label={P.site} placeholder={P.chooseSite} />
            )}
            sx={{ maxWidth: 480 }}
          />
          {site ? (
            <SiteAttendance
              key={site.value}
              siteId={site.value}
              siteNo={site.label.split(' · ')[0] ?? ''}
            />
          ) : (
            <Alert severity="info">{P.chooseSite}</Alert>
          )}
        </Box>
      )}
    </>
  );
}
