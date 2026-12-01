'use client';
import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { payTableSx } from '@/components/payroll/ui';
import { formatDate } from '@/lib/format';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { HireRow } from '@/server/services/machine-hire.service';
import { HIRE_STATE_TONE, hireState, hireStateLabel } from './hire-ui';

const H = t.machineHires;

/** A short list of hires (on a supplier or a site page); a row opens the hire. */
export function HireList({
  hires,
  show,
  emptyText,
}: {
  hires: HireRow[];
  /** Which party to show: the owner (on a site page) or the site (on a supplier page). */
  show: 'supplier' | 'site';
  emptyText: string;
}) {
  const router = useRouter();
  if (hires.length === 0) return <EmptyState title={emptyText} />;
  return (
    <TableContainer>
      <Table size="small" sx={payTableSx}>
        <TableHead>
          <TableRow>
            <TableCell>{H.f.machine}</TableCell>
            <TableCell>{show === 'supplier' ? H.f.supplier : H.f.site}</TableCell>
            <TableCell>{H.f.since}</TableCell>
            <TableCell align="right">{H.f.daysUsed}</TableCell>
            <TableCell align="right">{H.f.costSoFar}</TableCell>
            <TableCell align="right">{H.f.owed}</TableCell>
            <TableCell>{H.f.state}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {hires.map((h) => (
            <TableRow
              key={h.id}
              hover
              tabIndex={0}
              sx={{ cursor: 'pointer' }}
              onClick={() => router.push(`/machine-hires/${h.id}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') router.push(`/machine-hires/${h.id}`);
              }}
            >
              <TableCell>
                <Typography sx={{ fontWeight: 500 }}>{h.machineDescription}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {h.hireNo} · {H.rateTypes[h.rateType] ?? h.rateType}
                </Typography>
              </TableCell>
              <TableCell>
                {show === 'supplier' ? h.supplierName : `${h.siteNo} · ${h.siteName}`}
              </TableCell>
              <TableCell>
                <Box>{formatDate(h.fromDate)}</Box>
                {h.returnedOn ? (
                  <Typography variant="body2" color="text.secondary">
                    {H.returned.on(formatDate(h.returnedOn))}
                  </Typography>
                ) : null}
              </TableCell>
              <TableCell align="right">{h.daysUsed}</TableCell>
              <TableCell align="right">
                <MoneyText value={h.charge} strike={h.status === 'VOIDED'} />
              </TableCell>
              <TableCell align="right">
                <MoneyText
                  value={h.owed}
                  color={cmpMoney(h.owed, '0') > 0 ? 'warning.dark' : 'text.secondary'}
                />
              </TableCell>
              <TableCell>
                <StatusChip label={hireStateLabel(h)} tone={HIRE_STATE_TONE[hireState(h)]} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
