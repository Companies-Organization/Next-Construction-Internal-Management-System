'use client';
import Box from '@mui/material/Box';
import { useState } from 'react';
import { AttendanceSheet } from './AttendanceSheet';
import { MonthlySheet } from './MonthlySheet';

/** Day sheet plus month grid for one site; the grid reloads after each save. */
export function SiteAttendance({ siteId, siteNo }: { siteId: string; siteNo: string }) {
  const [saved, setSaved] = useState(0);
  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <AttendanceSheet siteId={siteId} onSaved={() => setSaved((k) => k + 1)} />
      <MonthlySheet siteId={siteId} siteNo={siteNo} reloadKey={saved} />
    </Box>
  );
}
