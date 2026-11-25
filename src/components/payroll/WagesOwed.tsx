'use client';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MoneyText } from '@/components/MoneyText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { sumMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { wagesOwedAction } from '@/app/(app)/payroll/actions';
import type { OwedRow } from '@/server/services/payroll.service';
import { CardTitle, payTableSx, Stat, StatStrip } from './ui';

const O = t.payroll.owed;

/** Everyone still owed wages, longest waiting first. */
export function WagesOwed() {
  const [rows, setRows] = useState<OwedRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    wagesOwedAction({}).then((res) => (res.ok ? setRows(res.data) : setError(res.error)));
  }, []);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!rows) return <Skeleton variant="rounded" height={200} />;
  const today = dayjs().startOf('day');
  return (
    <Card>
      <CardTitle title={O.title} />
      {rows.length === 0 ? (
        <EmptyState title={O.empty} />
      ) : (
        <>
          <StatStrip columns={2}>
            <Stat label={t.payroll.f.employees} value={rows.length} />
            <Stat
              label={O.owed}
              value={formatLkr(sumMoney(rows.map((r) => r.owed)))}
              color="warning.dark"
            />
          </StatStrip>
          <TableContainer>
            <Table size="small" sx={payTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{t.payroll.f.employee}</TableCell>
                  <TableCell>{O.runs}</TableCell>
                  <TableCell>{O.since}</TableCell>
                  <TableCell align="right">{O.owed}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => {
                  const days = today.diff(dayjs(r.oldestPeriodTo), 'day');
                  return (
                    <TableRow key={r.employeeId} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                          <PersonAvatar name={r.employeeName} photoFileId={r.photoFileId} />
                          <Box>
                            <MuiLink
                              component={Link}
                              href={`/employees/${r.employeeId}`}
                              underline="hover"
                              sx={{ fontWeight: 500 }}
                            >
                              {r.employeeName}
                            </MuiLink>
                            <Typography variant="body2" color="text.secondary">
                              {r.employeeNo} · {r.typeName}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>{r.runs}</TableCell>
                      <TableCell>
                        {formatDate(r.oldestPeriodTo)}
                        <Typography
                          component="span"
                          variant="body2"
                          color={days > 7 ? 'error.main' : 'text.secondary'}
                        >
                          {' · '}
                          {O.days(Math.max(0, days))}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 500 }}>
                        <MoneyText value={r.owed} color="warning.dark" />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </Card>
  );
}
