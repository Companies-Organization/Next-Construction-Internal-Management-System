'use client';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import 'dayjs/locale/en-gb';
import type { ReactNode } from 'react';
import { ConfirmProvider } from '@/components/feedback/ConfirmProvider';
import { NotifyProvider } from '@/components/feedback/NotifyProvider';

/** Client-side providers shared by every page. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="en-gb">
      <NotifyProvider>
        <ConfirmProvider>{children}</ConfirmProvider>
      </NotifyProvider>
    </LocalizationProvider>
  );
}
