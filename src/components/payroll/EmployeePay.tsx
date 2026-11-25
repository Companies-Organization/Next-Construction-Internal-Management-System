'use client';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import MuiLink from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { formatMinutes } from '@/lib/attendance';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import {
  getEmployeePayAction,
  voidAdvanceAction,
  voidWagePaymentAction,
} from '@/app/(app)/payroll/actions';
import type {
  AdvanceRow,
  EmployeePay as EmployeePayData,
  WagePaymentRow,
} from '@/server/services/payroll.service';
import { PaymentsCard } from './PaymentsCard';
import { AdvanceDialog, ReasonDialog, WagePaymentDialog } from './PayDialogs';
import { CardTitle, PAY_TONE, PAYMENT_TONE, payTableSx, Stat, StatStrip } from './ui';

const P = t.payroll;
const E = P.employee;
const METHODS = t.sites.payments.methods;
type Line = EmployeePayData['lines'][number];

/** An employee's wages: what is owed, pay runs, payments and advances. */
export function EmployeePay({
  employee,
}: {
  employee: { id: string; name: string; active: boolean };
}) {
  const [data, setData] = useState<EmployeePayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [paying, setPaying] = useState<Line | null>(null);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [voidPayment, setVoidPayment] = useState<WagePaymentRow | null>(null);
  const [voidAdvance, setVoidAdvance] = useState<AdvanceRow | null>(null);

  useEffect(() => {
    let live = true;
    getEmployeePayAction({ employeeId: employee.id }).then((res) => {
      if (!live) return;
      if (res.ok) {
        setData(res.data);
        setError(null);
      } else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, [employee.id, reload]);

  const done = () => {
    setPaying(null);
    setAdvanceOpen(false);
    setVoidPayment(null);
    setVoidAdvance(null);
    setReload((k) => k + 1);
  };

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Skeleton variant="rounded" height={200} />;

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <CardTitle
          title={E.runs}
          actions={
            employee.active ? (
              <Button
                variant="outlined"
                startIcon={<PaymentsOutlined />}
                onClick={() => setAdvanceOpen(true)}
              >
                {P.giveAdvance}
              </Button>
            ) : null
          }
        />
        <StatStrip columns={3}>
          <Stat
            label={E.owed}
            value={formatLkr(data.owed)}
            color={cmpMoney(data.owed, '0') > 0 ? 'warning.dark' : undefined}
          />
          <Stat
            label={E.advanceBalance}
            value={formatLkr(data.advanceBalance)}
            color={cmpMoney(data.advanceBalance, '0') > 0 ? 'error.main' : undefined}
          />
          <Stat label={E.paidTotal} value={formatLkr(data.paidTotal)} color="success.dark" />
        </StatStrip>
        {data.lines.length === 0 ? (
          <EmptyState title={E.noRuns} />
        ) : (
          <TableContainer>
            <Table size="small" sx={payTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{P.f.payRun}</TableCell>
                  <TableCell align="right">{P.f.days}</TableCell>
                  <TableCell align="right">{P.f.ot}</TableCell>
                  <TableCell align="right">{P.f.gross}</TableCell>
                  <TableCell align="right">{P.f.advance}</TableCell>
                  <TableCell align="right">{P.f.net}</TableCell>
                  <TableCell align="right">{P.f.balance}</TableCell>
                  <TableCell>{P.f.status}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.lines.map((l) => (
                  <TableRow key={l.id} hover>
                    <TableCell>
                      <MuiLink component={Link} href={`/payroll/${l.payRunId}`} underline="hover">
                        {l.payRunNo}
                      </MuiLink>
                      <Typography variant="body2" color="text.secondary">
                        {formatDate(l.periodFrom)} – {formatDate(l.periodTo)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{l.paidDays}</TableCell>
                    <TableCell align="right">
                      {l.otMinutes ? formatMinutes(l.otMinutes) : '—'}
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={l.grossPay} />
                    </TableCell>
                    <TableCell align="right">
                      {cmpMoney(l.advanceDeduction, '0') > 0 ? (
                        <MoneyText value={`-${l.advanceDeduction}`} color="error.main" />
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 500 }}>
                      <MoneyText value={l.netPay} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText
                        value={l.balance}
                        color={cmpMoney(l.balance, '0') > 0 ? 'warning.dark' : undefined}
                      />
                    </TableCell>
                    <TableCell>
                      <StatusChip label={P.payStatuses[l.payStatus]} tone={PAY_TONE[l.payStatus]} />
                    </TableCell>
                    <TableCell align="right">
                      {cmpMoney(l.balance, '0') > 0 ? (
                        <Button size="small" variant="outlined" onClick={() => setPaying(l)}>
                          {P.detail.pay}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <PaymentsCard
        title={`${E.payments} (${data.payments.length})`}
        payments={data.payments}
        onVoid={setVoidPayment}
        canVoid
        showRun
      />

      <Card>
        <CardTitle title={`${E.advances} (${data.advances.length})`} />
        {data.advances.length === 0 ? (
          <EmptyState title={E.noAdvances} />
        ) : (
          <TableContainer>
            <Table size="small" sx={payTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{P.f.advanceNo}</TableCell>
                  <TableCell>{P.f.date}</TableCell>
                  <TableCell>{P.f.method}</TableCell>
                  <TableCell align="right">{P.f.amount}</TableCell>
                  <TableCell>{P.f.status}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.advances.map((a) => (
                  <TableRow key={a.id} hover>
                    <TableCell sx={{ fontWeight: 500 }}>{a.advanceNo}</TableCell>
                    <TableCell>{formatDate(a.date)}</TableCell>
                    <TableCell>
                      {METHODS[a.method]}
                      {a.referenceNo ? ` · ${a.referenceNo}` : ''}
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={a.amount} strike={a.status === 'VOIDED'} />
                    </TableCell>
                    <TableCell>
                      <Tooltip title={a.voidReason ?? ''}>
                        <span>
                          <StatusChip
                            label={P.paymentStatuses[a.status]}
                            tone={PAYMENT_TONE[a.status]}
                          />
                        </span>
                      </Tooltip>
                    </TableCell>
                    <TableCell align="right">
                      {a.status === 'RECORDED' ? (
                        <Tooltip title={P.dialogs.void}>
                          <IconButton
                            size="small"
                            color="error"
                            aria-label={P.dialogs.voidAdvanceTitle(a.advanceNo)}
                            onClick={() => setVoidAdvance(a)}
                          >
                            <BlockOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {paying ? (
        <WagePaymentDialog
          line={{ id: paying.id, employeeName: employee.name, balance: paying.balance }}
          payRunNo={paying.payRunNo}
          onClose={() => setPaying(null)}
          onSaved={done}
        />
      ) : null}
      {advanceOpen ? (
        <AdvanceDialog
          employee={{ id: employee.id, name: employee.name }}
          onClose={() => setAdvanceOpen(false)}
          onSaved={done}
        />
      ) : null}
      {voidPayment ? (
        <ReasonDialog
          id={voidPayment.id}
          title={P.dialogs.voidPaymentTitle(voidPayment.paymentNo)}
          subtitle={`${formatLkr(voidPayment.amount)} · ${P.dialogs.voidSubtitle}`}
          submitLabel={P.dialogs.void}
          doneMessage={P.dialogs.voided}
          action={voidWagePaymentAction}
          onClose={() => setVoidPayment(null)}
          onSaved={done}
        />
      ) : null}
      {voidAdvance ? (
        <ReasonDialog
          id={voidAdvance.id}
          title={P.dialogs.voidAdvanceTitle(voidAdvance.advanceNo)}
          subtitle={`${formatLkr(voidAdvance.amount)} · ${P.dialogs.voidSubtitle}`}
          submitLabel={P.dialogs.void}
          doneMessage={P.dialogs.voided}
          action={voidAdvanceAction}
          onClose={() => setVoidAdvance(null)}
          onSaved={done}
        />
      ) : null}
    </Box>
  );
}
