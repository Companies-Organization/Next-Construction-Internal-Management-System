'use client';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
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
import { useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { ReasonDialog } from '@/components/payroll/PayDialogs';
import {
  CardTitle,
  PAY_TONE,
  PAYMENT_TONE,
  payTableSx,
  Stat,
  StatStrip,
} from '@/components/payroll/ui';
import { SupplierPaymentDialog } from '@/components/suppliers/SupplierPaymentDialog';
import { fileUrl } from '@/lib/files';
import { formatDate, formatDateTime } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { DeliveryDetail } from '@/server/services/supplier.service';
import { voidDeliveryAction } from '@/app/(app)/suppliers/actions';

const DL = t.deliveries;

export function DeliveryView({
  delivery: d,
  supplierOwed,
}: {
  delivery: DeliveryDetail;
  supplierOwed: string;
}) {
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const recorded = d.status === 'RECORDED';
  const done = () => {
    setPaying(false);
    setVoiding(false);
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {d.supplierName}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={d.deliveryNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              {recorded ? (
                <StatusChip label={DL.payStatuses[d.payStatus]} tone={PAY_TONE[d.payStatus]} />
              ) : (
                <StatusChip label={DL.statuses.VOIDED} tone="neutral" />
              )}
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {formatDate(d.deliveryDate)} ·{' '}
              <MuiLink component={Link} href={`/sites/${d.siteId}`} underline="hover">
                {d.siteNo} · {d.siteName}
              </MuiLink>
              {d.billNo ? ` · ${DL.f.billNo} ${d.billNo}` : ''}
            </Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mt: 0.25 }}>
              {DL.f.driver}:{' '}
              {d.driver
                ? [d.driver.name, d.driver.vehicleNo, d.driver.phone && formatPhone(d.driver.phone)]
                    .filter(Boolean)
                    .join(' · ')
                : DL.noDriver}
              {' · '}
              <MuiLink component={Link} href={`/suppliers/${d.supplierId}`} underline="hover">
                {d.supplierNo}
              </MuiLink>
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {d.billFileId ? (
              <Button
                variant="outlined"
                startIcon={<ReceiptLongOutlined />}
                href={fileUrl(d.billFileId)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {DL.detail.viewBill}
              </Button>
            ) : null}
            {recorded ? (
              <>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<BlockOutlined />}
                  onClick={() => setVoiding(true)}
                >
                  {DL.detail.void}
                </Button>
                {cmpMoney(d.balance, '0') > 0 ? (
                  <Button
                    variant="contained"
                    startIcon={<PaymentsOutlined />}
                    onClick={() => setPaying(true)}
                  >
                    {DL.detail.pay}
                  </Button>
                ) : null}
              </>
            ) : null}
          </Box>
        </Box>
        {!recorded ? (
          <Alert severity="warning" sx={{ borderRadius: 0 }}>
            {DL.detail.voidedBy(
              d.voidedByName ?? '',
              d.voidedAt ? formatDateTime(d.voidedAt) : '',
              d.voidReason ?? '',
            )}
          </Alert>
        ) : null}
        <StatStrip columns={4}>
          <Stat label={DL.f.itemsTotal} value={formatLkr(d.itemsTotal)} />
          <Stat label={DL.f.transport} value={formatLkr(d.transportCharge)} />
          <Stat label={DL.f.paid} value={formatLkr(d.paid)} color="success.dark" />
          <Stat
            label={DL.f.balance}
            value={formatLkr(d.balance)}
            color={cmpMoney(d.balance, '0') > 0 ? 'warning.dark' : undefined}
          />
        </StatStrip>
      </Card>

      <Card>
        <CardTitle title={DL.detail.lines} />
        <TableContainer>
          <Table size="small" sx={payTableSx}>
            <TableHead>
              <TableRow>
                <TableCell>{DL.f.material}</TableCell>
                <TableCell align="right">{DL.f.quantity}</TableCell>
                <TableCell align="right">{DL.f.unitPrice}</TableCell>
                <TableCell align="right">{DL.f.amount}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {d.lines.map((l, i) => (
                <TableRow key={i} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{l.materialName}</TableCell>
                  <TableCell align="right">
                    {l.quantity} {t.units[l.unit] ?? l.unit}
                  </TableCell>
                  <TableCell align="right">
                    <MoneyText value={l.unitPrice} />
                  </TableCell>
                  <TableCell align="right">
                    <MoneyText value={l.amount} />
                  </TableCell>
                </TableRow>
              ))}
              {cmpMoney(d.transportCharge, '0') > 0 ? (
                <TableRow>
                  <TableCell colSpan={3}>{DL.f.transport}</TableCell>
                  <TableCell align="right">
                    <MoneyText value={d.transportCharge} />
                  </TableCell>
                </TableRow>
              ) : null}
              <TableRow>
                <TableCell colSpan={3} sx={{ fontWeight: 600 }}>
                  {DL.f.total}
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>
                  <MoneyText value={d.total} strike={!recorded} />
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
        {d.notes ? (
          <Typography sx={{ px: 2.5, py: 1.5 }} color="text.secondary">
            {d.notes}
          </Typography>
        ) : null}
      </Card>

      <Card>
        <CardTitle title={`${DL.detail.payments} (${d.payments.length})`} />
        {d.payments.length === 0 ? (
          <EmptyState title={DL.detail.noPayments} />
        ) : (
          <TableContainer>
            <Table size="small" sx={payTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{t.supplierPayments.payment}</TableCell>
                  <TableCell>{DL.f.date}</TableCell>
                  <TableCell>{t.payroll.f.method}</TableCell>
                  <TableCell align="right">{t.supplierPayments.pays}</TableCell>
                  <TableCell>{DL.f.status}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {d.payments.map((p) => (
                  <TableRow key={p.paymentId} hover>
                    <TableCell sx={{ fontWeight: 500 }}>{p.paymentNo}</TableCell>
                    <TableCell>{formatDate(p.paymentDate)}</TableCell>
                    <TableCell>{t.sites.payments.methods[p.method]}</TableCell>
                    <TableCell align="right">
                      <MoneyText value={p.amount} strike={p.status === 'VOIDED'} />
                    </TableCell>
                    <TableCell>
                      <StatusChip
                        label={t.payroll.paymentStatuses[p.status]}
                        tone={PAYMENT_TONE[p.status]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {paying ? (
        <SupplierPaymentDialog
          supplier={{ id: d.supplierId, name: d.supplierName }}
          owed={supplierOwed}
          onlyBillId={d.id}
          onClose={() => setPaying(false)}
          onSaved={done}
        />
      ) : null}
      {voiding ? (
        <ReasonDialog
          id={d.id}
          title={DL.detail.voidTitle(d.deliveryNo)}
          subtitle={`${formatLkr(d.total)} · ${DL.detail.voidSubtitle}`}
          submitLabel={t.payroll.dialogs.void}
          doneMessage={DL.detail.voided}
          action={voidDeliveryAction}
          onClose={() => setVoiding(false)}
          onSaved={done}
        />
      ) : null}
    </Box>
  );
}
