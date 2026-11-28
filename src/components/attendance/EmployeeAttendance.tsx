'use client';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { formatMinutes, type AttendanceStatus } from '@/lib/attendance';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import { getEmployeeMonthAction } from '@/app/(app)/attendance/actions';
import type { MonthDay, MonthTotals } from '@/server/services/workforce.service';

const W = t.workforce;
const TONE: Record<AttendanceStatus, 'success' | 'warning' | 'error' | 'primary'> = {
  PRESENT: 'success',
  HALF_DAY: 'warning',
  ABSENT: 'error',
  LEAVE: 'primary',
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Box sx={{ p: 2, bgcolor: 'background.paper' }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.25rem', fontWeight: 500, mt: 0.5 }}>{value}</Typography>
    </Box>
  );
}

/** One employee's attendance for a month: totals and each day. */
export function EmployeeAttendance({ employeeId }: { employeeId: string }) {
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'));
  const [data, setData] = useState<{ days: MonthDay[]; totals: MonthTotals } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getEmployeeMonthAction({ employeeId, month }).then((res) => {
      if (!live) return;
      if (res.ok) {
        setData(res.data);
        setError(null);
      } else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, [employeeId, month]);

  return (
    <Card>
      <Box
        sx={{
          px: 2.5,
          py: 2,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          flexWrap: 'wrap',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" component="h2" sx={{ flex: 1 }}>
          {W.employee.monthTitle}
        </Typography>
        <DatePicker
          views={['year', 'month']}
          value={dayjs(`${month}-01`)}
          onChange={(v) => v && v.isValid() && setMonth(v.format('YYYY-MM'))}
          format="MMMM YYYY"
          maxDate={dayjs()}
          slotProps={{
            textField: { sx: { width: 190 }, inputProps: { 'aria-label': W.month.month } },
          }}
        />
      </Box>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {!data ? (
        <Box sx={{ p: 2 }}>
          <Skeleton variant="rounded" height={120} />
        </Box>
      ) : (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(6, 1fr)' },
              gap: '1px',
              bgcolor: 'divider',
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            <Stat label={W.month.paidDays} value={data.totals.paidDays} />
            <Stat label={W.attendanceStatuses.PRESENT} value={data.totals.present} />
            <Stat label={W.attendanceStatuses.HALF_DAY} value={data.totals.halfDays} />
            <Stat
              label={`${W.attendanceStatuses.ABSENT} / ${W.attendanceStatuses.LEAVE}`}
              value={`${data.totals.absent} / ${data.totals.leave}`}
            />
            <Stat label={W.month.worked} value={formatMinutes(data.totals.workedMinutes)} />
            <Stat label={W.month.ot} value={formatMinutes(data.totals.otMinutes)} />
          </Box>
          {data.days.length ? (
            <TableContainer>
              <Table
                size="small"
                sx={{
                  '& th': { bgcolor: 'tableHead', fontWeight: 500 },
                  '& td, & th': { py: 1.1, whiteSpace: 'nowrap' },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>{W.sheet.date}</TableCell>
                    <TableCell>{t.sites.fields.site}</TableCell>
                    <TableCell>{t.employees.fields.status}</TableCell>
                    <TableCell>
                      {W.sheet.checkIn}–{W.sheet.checkOut}
                    </TableCell>
                    <TableCell align="right">{W.sheet.hours}</TableCell>
                    <TableCell align="right">{W.sheet.ot}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.days.map((d) => (
                    <TableRow key={d.date} hover>
                      <TableCell>
                        {formatDate(d.date)}{' '}
                        <Typography component="span" variant="body2" color="text.secondary">
                          {dayjs(d.date).format('ddd')}
                        </Typography>
                      </TableCell>
                      <TableCell>{d.siteNo}</TableCell>
                      <TableCell>
                        <StatusChip label={W.attendanceStatuses[d.status]} tone={TONE[d.status]} />
                      </TableCell>
                      <TableCell>{d.checkIn ? `${d.checkIn}–${d.checkOut ?? '…'}` : '—'}</TableCell>
                      <TableCell align="right">
                        {d.workedMinutes === null ? '—' : formatMinutes(d.workedMinutes)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: d.otMinutes ? 'warning.dark' : undefined }}
                      >
                        {d.otMinutes ? formatMinutes(d.otMinutes) : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <EmptyState title={W.employee.monthEmpty} />
          )}
        </>
      )}
    </Card>
  );
}
