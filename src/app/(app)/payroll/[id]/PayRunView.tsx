'use client';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useState } from 'react';
import { exportToExcel } from '@/components/data-table/export-excel';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { PaymentsCard } from '@/components/payroll/PaymentsCard';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PayAllDialog, ReasonDialog, WagePaymentDialog } from '@/components/payroll/PayDialogs';
import {
  CardTitle,
  PAY_TONE,
  payTableSx,
  RUN_TONE,
  Stat,
  StatStrip,
} from '@/components/payroll/ui';
import { formatMinutes } from '@/lib/attendance';
import { formatDate, formatDateTime } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { cmpMoney, sumMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { PayLineView, PayRunDetail, WagePaymentRow } from '@/server/services/payroll.service';
import { cancelPayRunAction, voidWagePaymentAction } from '../actions';

const P = t.payroll;

export function PayRunView({ run }: { run: PayRunDetail }) {
  const router = useRouter();
  const [paying, setPaying] = useState<PayLineView | null>(null);
  const [payAll, setPayAll] = useState(false);
  const [voiding, setVoiding] = useState<WagePaymentRow | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const active = run.status === 'ACTIVE';
  const owing = run.lines.filter((l) => cmpMoney(l.balance, '0') > 0);
  const recorded = run.payments.filter((p) => p.status === 'RECORDED');
  const done = () => {
    setPaying(null);
    setPayAll(false);
    setVoiding(null);
    setCancelling(false);
    router.refresh();
  };
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const exportRun = () =>
    exportToExcel(
      `${run.payRunNo}-wages`,
      run.payRunNo,
      [
        {
          header: t.employees.fields.employeeNo,
          value: (l: PayLineView) => l.employeeNo,
          width: 12,
        },
        { header: P.f.employee, value: (l) => l.employeeName, width: 24 },
        { header: t.employees.fields.type, value: (l) => l.typeName, width: 16 },
        {
          header: P.f.sites,
          value: (l) => l.sites.map((s) => `${s.siteNo} (${s.paidDays}d)`).join(', '),
          width: 26,
        },
        { header: P.f.days, value: (l) => Number(l.paidDays), width: 10 },
        {
          header: `${P.f.ot} (h)`,
          value: (l) => Math.round((l.otMinutes / 60) * 100) / 100,
          width: 8,
        },
        { header: P.f.dayRate, value: (l) => Number(l.dayRate), width: 12 },
        { header: P.f.otRate, value: (l) => Number(l.otRate), width: 12 },
        { header: P.f.basic, value: (l) => Number(l.basicPay), width: 14 },
        { header: P.f.otPay, value: (l) => Number(l.otPay), width: 12 },
        { header: P.f.gross, value: (l) => Number(l.grossPay), width: 14 },
        { header: P.f.advance, value: (l) => Number(l.advanceDeduction), width: 12 },
        { header: P.f.net, value: (l) => Number(l.netPay), width: 14 },
        { header: P.f.paid, value: (l) => Number(l.paid), width: 14 },
        { header: P.f.balance, value: (l) => Number(l.balance), width: 14 },
      ],
      run.lines,
    );

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {formatDate(run.periodFrom)} – {formatDate(run.periodTo)}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={run.payRunNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              {active ? (
                <StatusChip
                  label={
                    P.payStatuses[
                      cmpMoney(run.totals.balance, '0') <= 0
                        ? 'PAID'
                        : cmpMoney(run.totals.paid, '0') > 0
                          ? 'PARTLY_PAID'
                          : 'UNPAID'
                    ]
                  }
                  tone={
                    PAY_TONE[
                      cmpMoney(run.totals.balance, '0') <= 0
                        ? 'PAID'
                        : cmpMoney(run.totals.paid, '0') > 0
                          ? 'PARTLY_PAID'
                          : 'UNPAID'
                    ]
                  }
                />
              ) : (
                <StatusChip label={P.runStatuses.CANCELLED} tone={RUN_TONE.CANCELLED} />
              )}
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {P.f.created} {formatDateTime(run.createdAt)}
              {run.notes ? ` · ${run.notes}` : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              startIcon={<FileDownloadOutlined />}
              onClick={() => void exportRun()}
            >
              {P.detail.export}
            </Button>
            {active ? (
              <>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<BlockOutlined />}
                  onClick={() => setCancelling(true)}
                >
                  {P.detail.cancel}
                </Button>
                <Button
                  variant="contained"
                  startIcon={<PaymentsOutlined />}
                  disabled={owing.length === 0}
                  onClick={() => setPayAll(true)}
                >
                  {P.detail.payAll}
                </Button>
              </>
            ) : null}
          </Box>
        </Box>
        {active ? (
          <Alert severity="info" sx={{ borderRadius: 0 }}>
            {P.detail.locked}
          </Alert>
        ) : (
          <Alert severity="warning" sx={{ borderRadius: 0 }}>
            {run.cancelledByName && run.cancelledAt
              ? P.detail.cancelled(
                  run.cancelledByName,
                  formatDateTime(run.cancelledAt),
                  run.cancelReason ?? '',
                )
              : P.detail.cancelledShort}
          </Alert>
        )}
        <StatStrip columns={5}>
          <Stat label={P.f.gross} value={formatLkr(run.totals.grossPay)} />
          <Stat label={P.f.advances} value={formatLkr(run.totals.advanceDeduction)} />
          <Stat label={P.f.net} value={formatLkr(run.totals.netPay)} />
          <Stat label={P.f.paid} value={formatLkr(run.totals.paid)} color="success.dark" />
          <Stat
            label={P.f.balance}
            value={formatLkr(run.totals.balance)}
            color={cmpMoney(run.totals.balance, '0') > 0 ? 'warning.dark' : undefined}
          />
        </StatStrip>
      </Card>

      <Card>
        <CardTitle title={P.detail.lines(run.lines.length)} />
        <TableContainer>
          <Table size="small" sx={payTableSx}>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>{P.f.employee}</TableCell>
                <TableCell align="right">{P.f.days}</TableCell>
                <TableCell align="right">{P.f.ot}</TableCell>
                <TableCell align="right">{P.f.gross}</TableCell>
                <TableCell align="right">{P.f.advance}</TableCell>
                <TableCell align="right">{P.f.net}</TableCell>
                <TableCell align="right">{P.f.paid}</TableCell>
                <TableCell align="right">{P.f.balance}</TableCell>
                <TableCell>{P.f.status}</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {run.lines.map((l) => (
                <Fragment key={l.id}>
                  <TableRow hover>
                    <TableCell padding="checkbox">
                      <IconButton
                        size="small"
                        onClick={() => toggle(l.id)}
                        aria-label={P.detail.perSite}
                        aria-expanded={open.has(l.id)}
                      >
                        {open.has(l.id) ? <KeyboardArrowUp /> : <KeyboardArrowDown />}
                      </IconButton>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                        <PersonAvatar name={l.employeeName} photoFileId={l.photoFileId} />
                        <Box>
                          <MuiLink
                            component={Link}
                            href={`/employees/${l.employeeId}`}
                            underline="hover"
                            sx={{ fontWeight: 500 }}
                          >
                            {l.employeeName}
                          </MuiLink>
                          <Typography variant="body2" color="text.secondary">
                            {l.employeeNo} · {l.typeName}
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell align="right">{l.paidDays}</TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: l.otMinutes ? 'warning.dark' : undefined }}
                    >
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
                      <MoneyText value={l.netPay} strike={!active} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={l.paid} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText
                        value={l.balance}
                        color={cmpMoney(l.balance, '0') > 0 ? 'warning.dark' : undefined}
                      />
                    </TableCell>
                    <TableCell>
                      {active ? (
                        <StatusChip
                          label={P.payStatuses[l.payStatus]}
                          tone={PAY_TONE[l.payStatus]}
                        />
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {active && cmpMoney(l.balance, '0') > 0 ? (
                        <Button size="small" variant="outlined" onClick={() => setPaying(l)}>
                          {P.detail.pay}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell
                      colSpan={11}
                      sx={{ p: 0, borderBottom: open.has(l.id) ? 1 : 0, borderColor: 'divider' }}
                    >
                      <Collapse in={open.has(l.id)} unmountOnExit>
                        <Box sx={{ px: 7, py: 1.5, bgcolor: 'grey50' }}>
                          <Typography variant="body2" sx={{ fontWeight: 500, mb: 0.5 }}>
                            {P.detail.perSite} · {P.f.dayRate} {formatLkr(l.dayRate)} · {P.f.otRate}{' '}
                            {formatLkr(l.otRate)}
                          </Typography>
                          <Table size="small" sx={{ '& td, & th': { py: 0.5, borderBottom: 0 } }}>
                            <TableBody>
                              {l.sites.map((s) => (
                                <TableRow key={s.siteId}>
                                  <TableCell>
                                    <MuiLink
                                      component={Link}
                                      href={`/sites/${s.siteId}`}
                                      underline="hover"
                                    >
                                      {s.siteNo}
                                    </MuiLink>{' '}
                                    · {s.siteName}
                                  </TableCell>
                                  <TableCell align="right">
                                    {s.paidDays} {P.f.days.toLowerCase()}
                                  </TableCell>
                                  <TableCell align="right">
                                    {s.otMinutes ? `${formatMinutes(s.otMinutes)} ${P.f.ot}` : ''}
                                  </TableCell>
                                  <TableCell align="right">
                                    <MoneyText value={s.amount} />
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </Box>
                      </Collapse>
                    </TableCell>
                  </TableRow>
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <PaymentsCard payments={run.payments} onVoid={setVoiding} canVoid />

      {paying ? (
        <WagePaymentDialog
          line={paying}
          payRunNo={run.payRunNo}
          onClose={() => setPaying(null)}
          onSaved={done}
        />
      ) : null}
      {payAll ? (
        <PayAllDialog
          payRunId={run.id}
          people={owing.length}
          total={sumMoney(owing.map((l) => l.balance))}
          onClose={() => setPayAll(false)}
          onSaved={done}
        />
      ) : null}
      {voiding ? (
        <ReasonDialog
          id={voiding.id}
          title={P.dialogs.voidPaymentTitle(voiding.paymentNo)}
          subtitle={`${formatLkr(voiding.amount)} · ${P.dialogs.voidSubtitle}`}
          submitLabel={P.dialogs.void}
          doneMessage={P.dialogs.voided}
          action={voidWagePaymentAction}
          onClose={() => setVoiding(null)}
          onSaved={done}
        />
      ) : null}
      {cancelling ? (
        <ReasonDialog
          id={run.id}
          title={P.dialogs.cancelTitle(run.payRunNo)}
          subtitle={
            recorded.length ? P.errors.hasPayments(recorded.length) : P.dialogs.cancelSubtitle
          }
          submitLabel={P.dialogs.cancelConfirm}
          doneMessage={P.dialogs.cancelDone}
          action={cancelPayRunAction}
          onClose={() => setCancelling(false)}
          onSaved={done}
        />
      ) : null}
    </Box>
  );
}
