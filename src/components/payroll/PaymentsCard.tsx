'use client';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { WagePaymentRow } from '@/server/services/payroll.service';
import { CardTitle, PAYMENT_TONE, payTableSx } from './ui';

const P = t.payroll;
const METHODS = t.sites.payments.methods;

/** Wage payments list (used on the pay run and on the employee's Pay tab). */
export function PaymentsCard({
  payments,
  onVoid,
  canVoid,
  title,
  showRun,
}: {
  payments: WagePaymentRow[];
  onVoid: (p: WagePaymentRow) => void;
  canVoid: boolean;
  title?: string;
  showRun?: boolean;
}) {
  return (
    <Card>
      <CardTitle title={title ?? P.detail.payments(payments.length)} />
      {payments.length === 0 ? (
        <EmptyState title={P.detail.noPayments} />
      ) : (
        <TableContainer>
          <Table size="small" sx={payTableSx}>
            <TableHead>
              <TableRow>
                <TableCell>{P.f.payment}</TableCell>
                <TableCell>{P.f.date}</TableCell>
                <TableCell>{showRun ? P.f.payRun : P.f.employee}</TableCell>
                <TableCell>{P.f.method}</TableCell>
                <TableCell align="right">{P.f.amount}</TableCell>
                <TableCell>{P.f.status}</TableCell>
                {canVoid ? <TableCell /> : null}
              </TableRow>
            </TableHead>
            <TableBody>
              {payments.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{p.paymentNo}</TableCell>
                  <TableCell>{formatDate(p.paymentDate)}</TableCell>
                  <TableCell>
                    {showRun ? (
                      <MuiLink component={Link} href={`/payroll/${p.payRunId}`} underline="hover">
                        {p.payRunNo}
                      </MuiLink>
                    ) : (
                      `${p.employeeName} · ${p.employeeNo}`
                    )}
                  </TableCell>
                  <TableCell>
                    {METHODS[p.method]}
                    {p.referenceNo ? (
                      <Typography component="span" variant="body2" color="text.secondary">
                        {' '}
                        · {p.referenceNo}
                      </Typography>
                    ) : null}
                  </TableCell>
                  <TableCell align="right">
                    <MoneyText value={p.amount} strike={p.status === 'VOIDED'} />
                  </TableCell>
                  <TableCell>
                    <Tooltip title={p.voidReason ?? ''}>
                      <span>
                        <StatusChip
                          label={P.paymentStatuses[p.status]}
                          tone={PAYMENT_TONE[p.status]}
                        />
                      </span>
                    </Tooltip>
                  </TableCell>
                  {canVoid ? (
                    <TableCell align="right">
                      {p.status === 'RECORDED' ? (
                        <Button size="small" color="error" onClick={() => onVoid(p)}>
                          {P.detail.void}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}
