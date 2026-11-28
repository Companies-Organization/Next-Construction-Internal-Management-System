'use client';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import { exportToExcel } from '@/components/data-table/export-excel';
import { formatMinutes, type AttendanceStatus } from '@/lib/attendance';
import { t } from '@/lib/strings/en';
import { getSiteMonthAction } from '@/app/(app)/attendance/actions';
import type { SiteMonthRow } from '@/server/services/workforce.service';

const W = t.workforce;
const COLORS: Record<AttendanceStatus, string> = {
  PRESENT: 'success.dark',
  HALF_DAY: 'warning.dark',
  ABSENT: 'error.main',
  LEAVE: 'info.main',
};

/** Workers × days for one site and month, with totals and Excel export. */
export function MonthlySheet({
  siteId,
  siteNo,
  reloadKey = 0,
}: {
  siteId: string;
  siteNo: string;
  reloadKey?: number;
}) {
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'));
  const [data, setData] = useState<{ from: string; to: string; rows: SiteMonthRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getSiteMonthAction({ siteId, month }).then((res) => {
      if (!live) return;
      if (res.ok) {
        setData(res.data);
        setError(null);
      } else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, [siteId, month, reloadKey]);

  const days = data
    ? Array.from({ length: dayjs(data.to).date() }, (_, i) =>
        dayjs(data.from).add(i, 'day').format('YYYY-MM-DD'),
      )
    : [];

  const exportXlsx = () => {
    if (!data) return;
    void exportToExcel(
      `${siteNo}-attendance-${month}`,
      month,
      [
        {
          header: W.month.employee,
          value: (r: SiteMonthRow) => `${r.employeeName} (${r.employeeNo})`,
          width: 28,
        },
        ...days.map((d) => ({
          header: String(dayjs(d).date()),
          value: (r: SiteMonthRow) => (r.days[d] ? W.attendanceShort[r.days[d]!] : ''),
          width: 4,
        })),
        {
          header: W.month.paidDays,
          value: (r: SiteMonthRow) => Number(r.totals.paidDays),
          width: 10,
        },
        {
          header: W.month.worked,
          value: (r: SiteMonthRow) => Number((r.totals.workedMinutes / 60).toFixed(2)),
          width: 10,
        },
        {
          header: W.month.ot,
          value: (r: SiteMonthRow) => Number((r.totals.otMinutes / 60).toFixed(2)),
          width: 8,
        },
      ],
      data.rows,
    );
  };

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
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" component="h2">
            {W.month.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {W.month.legend}
          </Typography>
        </Box>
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
        <Button
          variant="outlined"
          startIcon={<FileDownloadOutlined />}
          onClick={exportXlsx}
          disabled={!data?.rows.length}
        >
          {W.month.export}
        </Button>
      </Box>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {!data ? (
        <Box sx={{ p: 2 }}>
          <Skeleton variant="rounded" height={120} />
        </Box>
      ) : data.rows.length === 0 ? (
        <EmptyState title={W.month.empty} />
      ) : (
        <TableContainer>
          <Table
            size="small"
            sx={{
              '& th, & td': { px: 0.75, py: 0.75, textAlign: 'center', whiteSpace: 'nowrap' },
              '& th': { bgcolor: 'tableHead', fontWeight: 500 },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell
                  sx={{
                    textAlign: 'left !important',
                    position: 'sticky',
                    left: 0,
                    zIndex: 1,
                    minWidth: 180,
                  }}
                >
                  {W.month.employee}
                </TableCell>
                {days.map((d) => {
                  const wd = dayjs(d).day();
                  return (
                    <TableCell key={d} sx={{ color: wd === 0 ? 'error.main' : undefined }}>
                      {dayjs(d).date()}
                    </TableCell>
                  );
                })}
                <TableCell>{W.month.paidDays}</TableCell>
                <TableCell>{W.month.worked}</TableCell>
                <TableCell>{W.month.ot}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.rows.map((r) => (
                <TableRow key={r.employeeId} hover>
                  <TableCell
                    sx={{
                      textAlign: 'left !important',
                      position: 'sticky',
                      left: 0,
                      bgcolor: 'background.paper',
                      zIndex: 1,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {r.employeeName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {r.employeeNo} · {r.employeeType}
                    </Typography>
                  </TableCell>
                  {days.map((d) => {
                    const s = r.days[d];
                    return (
                      <TableCell
                        key={d}
                        sx={{ fontWeight: 600, color: s ? COLORS[s] : 'text.disabled' }}
                        title={s ? W.attendanceStatuses[s] : ''}
                      >
                        {s ? W.attendanceShort[s] : '·'}
                      </TableCell>
                    );
                  })}
                  <TableCell sx={{ fontWeight: 600 }}>{r.totals.paidDays}</TableCell>
                  <TableCell>{formatMinutes(r.totals.workedMinutes)}</TableCell>
                  <TableCell sx={{ color: r.totals.otMinutes ? 'warning.dark' : undefined }}>
                    {formatMinutes(r.totals.otMinutes)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}
