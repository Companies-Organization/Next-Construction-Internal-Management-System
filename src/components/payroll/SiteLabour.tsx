'use client';
import Alert from '@mui/material/Alert';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MoneyText } from '@/components/MoneyText';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { t } from '@/lib/strings/en';
import { getSiteLabourAction } from '@/app/(app)/payroll/actions';
import type { SiteLabour as SiteLabourData } from '@/server/services/payroll.service';
import { CardTitle, payTableSx, Stat, StatStrip } from './ui';

const P = t.payroll;

/** Labour cost of one site, from its pay runs. */
export function SiteLabour({ siteId }: { siteId: string }) {
  const [data, setData] = useState<SiteLabourData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getSiteLabourAction({ siteId }).then((res) => {
      if (!live) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, [siteId]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Skeleton variant="rounded" height={160} />;
  return (
    <Card>
      <CardTitle title={P.site.cost} />
      <StatStrip columns={2}>
        <Stat label={P.site.cost} value={formatLkr(data.cost)} hint={P.site.costHelp} />
        <Stat label={P.site.days} value={data.paidDays} />
      </StatStrip>
      {data.runs.length === 0 ? (
        <EmptyState title={P.site.empty} />
      ) : (
        <TableContainer>
          <Table size="small" sx={payTableSx}>
            <TableHead>
              <TableRow>
                <TableCell>{P.f.payRun}</TableCell>
                <TableCell>{P.f.period}</TableCell>
                <TableCell align="right">{P.site.workers}</TableCell>
                <TableCell align="right">{P.f.days}</TableCell>
                <TableCell align="right">{P.f.amount}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.runs.map((r) => (
                <TableRow key={r.payRunId} hover>
                  <TableCell>
                    <MuiLink component={Link} href={`/payroll/${r.payRunId}`} underline="hover">
                      {r.payRunNo}
                    </MuiLink>
                  </TableCell>
                  <TableCell>
                    {formatDate(r.periodFrom)} – {formatDate(r.periodTo)}
                  </TableCell>
                  <TableCell align="right">{r.workers}</TableCell>
                  <TableCell align="right">{r.paidDays}</TableCell>
                  <TableCell align="right">
                    <MoneyText value={r.amount} />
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
