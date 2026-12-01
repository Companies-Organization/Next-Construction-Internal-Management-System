'use client';
import Add from '@mui/icons-material/Add';
import ArchiveOutlined from '@mui/icons-material/ArchiveOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import UnarchiveOutlined from '@mui/icons-material/UnarchiveOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DetailList } from '@/components/DetailList';
import { DetailSection } from '@/components/DetailSection';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { LinkButton } from '@/components/LinkButton';
import { MoneyText } from '@/components/MoneyText';
import { ReasonDialog } from '@/components/payroll/PayDialogs';
import { CardTitle, PAYMENT_TONE, payTableSx, Stat, StatStrip } from '@/components/payroll/ui';
import { HireList } from '@/components/machines/HireList';
import { MachineHireDialog } from '@/components/machines/MachineHireDialog';
import { DeliveriesTable } from '@/components/suppliers/DeliveriesTable';
import { DeliveryDialog } from '@/components/suppliers/DeliveryDialog';
import { DriverDialog } from '@/components/suppliers/DriverDialog';
import { SupplierPaymentDialog } from '@/components/suppliers/SupplierPaymentDialog';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { HistoryEntry } from '@/server/services/audit.service';
import type { HireRow } from '@/server/services/machine-hire.service';
import type {
  DriverRow,
  SupplierDetail,
  SupplierPaymentRow,
} from '@/server/services/supplier.service';
import {
  deleteDriverAction,
  deleteSupplierAction,
  updateDriverAction,
  voidSupplierPaymentAction,
} from '../actions';
import { SUPPLIER_STATUS_TONE, SupplierAvatar } from '../SuppliersTable';

const S = t.suppliers;
const DR = S.drivers;
type TabKey = 'details' | 'deliveries' | 'hires' | 'payments' | 'drivers' | 'history';

const historyLabel = (field: string) =>
  S.history[field] ?? (S.fields as Record<string, string>)[field] ?? field;
const historyValue = (field: string, v: unknown): string | undefined => {
  if (field === 'status' && (v === 'ACTIVE' || v === 'INACTIVE')) return S.statuses[v];
  return undefined;
};

export function SupplierDetailView({
  supplier: s,
  history,
  drivers,
  payments,
  hires,
}: {
  supplier: SupplierDetail;
  history: HistoryEntry[];
  drivers: DriverRow[];
  payments: SupplierPaymentRow[];
  hires: HireRow[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [tab, setTab] = useState<TabKey>('details');
  const [dialog, setDialog] = useState<
    | { kind: 'delivery' }
    | { kind: 'pay' }
    | { kind: 'hire' }
    | { kind: 'driver'; driver: DriverRow | null }
    | { kind: 'voidPayment'; payment: SupplierPaymentRow }
    | null
  >(null);
  const [reload, setReload] = useState(0);
  const active = s.status === 'ACTIVE';
  const done = () => {
    setDialog(null);
    setReload((k) => k + 1);
    router.refresh();
  };

  const remove = async () => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: S.deleteHeading(s.name),
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteSupplierAction({ id: s.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    router.push('/suppliers');
    router.refresh();
  };

  const setDriverActive = async (d: DriverRow, isActive: boolean) => {
    const res = await updateDriverAction({
      id: d.id,
      name: d.name,
      phone: d.phone ? formatPhone(d.phone) : '',
      vehicleNo: d.vehicleNo ?? '',
      notes: d.notes ?? '',
      isActive,
    });
    if (!res.ok) return notify.error(res.error);
    notify.success(DR.saved);
    router.refresh();
  };
  const removeDriver = async (d: DriverRow) => {
    const ok = await confirm({
      title: DR.deleteTitle,
      heading: DR.deleteHeading(d.name),
      body: DR.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteDriverAction({ id: d.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(DR.deleted);
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <SupplierAvatar size={72} />
          <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {s.name}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={s.supplierNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={S.statuses[s.status]} tone={SUPPLIER_STATUS_TONE[s.status]} />
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {s.typeName} · {s.ownerName}
              {s.primaryPhone ? ` · ${formatPhone(s.primaryPhone)}` : ''} · {s.city}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteOutline />}
              onClick={() => void remove()}
            >
              {t.common.delete}
            </Button>
            <LinkButton
              href={`/suppliers/${s.id}/edit`}
              variant="outlined"
              startIcon={<EditOutlined />}
            >
              {t.common.edit}
            </LinkButton>
            {active ? (
              <Button
                variant="outlined"
                startIcon={<LocalShippingOutlined />}
                onClick={() => setDialog({ kind: 'delivery' })}
              >
                {S.recordDelivery}
              </Button>
            ) : null}
            <Button
              variant="contained"
              startIcon={<PaymentsOutlined />}
              disabled={cmpMoney(s.owed, '0') <= 0}
              onClick={() => setDialog({ kind: 'pay' })}
            >
              {S.pay}
            </Button>
          </Box>
        </Box>
        <StatStrip columns={3}>
          <Stat label={S.fields.billed} value={formatLkr(s.billed)} />
          <Stat label={S.fields.paid} value={formatLkr(s.paid)} color="success.dark" />
          <Stat
            label={S.fields.owed}
            value={formatLkr(s.owed)}
            color={cmpMoney(s.owed, '0') > 0 ? 'warning.dark' : undefined}
          />
        </StatStrip>
        <Divider />
        <Tabs
          value={tab}
          onChange={(_e, v: TabKey) => setTab(v)}
          variant="scrollable"
          allowScrollButtonsMobile
          sx={{ px: 2 }}
        >
          <Tab value="details" label={S.tabs.details} />
          <Tab value="deliveries" label={S.tabs.deliveries} />
          <Tab value="hires" label={`${t.machineHires.card.supplierTab} (${hires.length})`} />
          <Tab value="payments" label={`${S.tabs.payments} (${payments.length})`} />
          <Tab value="drivers" label={`${S.tabs.drivers} (${drivers.length})`} />
          <Tab value="history" label={`${S.tabs.history} (${history.length})`} />
        </Tabs>
      </Card>

      {tab === 'details' ? (
        <Box
          sx={{
            display: 'grid',
            gap: 2.5,
            gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
            alignItems: 'start',
          }}
        >
          <DetailSection title={S.sections.contact}>
            <DetailList
              columns={1}
              items={[
                { label: S.fields.ownerName, value: s.ownerName },
                {
                  label: S.fields.phones,
                  value: (
                    <Box component="span" sx={{ display: 'grid', gap: 0.25 }}>
                      {s.phones.map((p) => (
                        <span key={p.number}>
                          <Box
                            component="a"
                            href={`tel:${p.number}`}
                            sx={{ color: 'primary.main' }}
                          >
                            {formatPhone(p.number)}
                          </Box>{' '}
                          <Typography component="span" variant="body2" color="text.secondary">
                            {t.phones.labels[p.label]}
                            {p.isPrimary ? ` · ${t.phones.main}` : ''}
                          </Typography>
                        </span>
                      ))}
                    </Box>
                  ),
                },
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.address}>
            <DetailList
              items={[
                { label: S.fields.address, value: s.addressLine },
                { label: S.fields.city, value: s.city },
                { label: S.fields.district, value: s.district },
                { label: S.fields.province, value: s.province },
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.bank}>
            <DetailList
              items={[
                { label: S.fields.bankName, value: s.bankName },
                { label: S.fields.bankBranch, value: s.bankBranch },
                { label: S.fields.bankAccountName, value: s.bankAccountName },
                { label: S.fields.bankAccountNo, value: s.bankAccountNo },
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.notes}>
            <Typography
              sx={{ whiteSpace: 'pre-wrap' }}
              color={s.notes ? 'text.primary' : 'text.secondary'}
            >
              {s.notes || '—'}
            </Typography>
          </DetailSection>
        </Box>
      ) : null}

      {tab === 'deliveries' ? (
        <DeliveriesTable fixed={{ id: 'supplierId', value: s.id }} reloadKey={reload} />
      ) : null}

      {tab === 'hires' ? (
        <Card>
          <CardTitle
            title={`${t.machineHires.card.supplierTab} (${hires.length})`}
            actions={
              active ? (
                <Button
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={() => setDialog({ kind: 'hire' })}
                >
                  {t.machineHires.card.record}
                </Button>
              ) : undefined
            }
          />
          <HireList hires={hires} show="site" emptyText={t.machineHires.card.supplierEmpty} />
        </Card>
      ) : null}

      {tab === 'payments' ? (
        <Card>
          <CardTitle title={`${S.tabs.payments} (${payments.length})`} />
          {payments.length === 0 ? (
            <EmptyState title={t.supplierPayments.empty} />
          ) : (
            <TableContainer>
              <Table size="small" sx={payTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t.supplierPayments.payment}</TableCell>
                    <TableCell>{t.payroll.f.date}</TableCell>
                    <TableCell>{t.payroll.f.method}</TableCell>
                    <TableCell>{t.supplierPayments.bills}</TableCell>
                    <TableCell align="right">{t.payroll.f.amount}</TableCell>
                    <TableCell>{t.payroll.f.status}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{p.paymentNo}</TableCell>
                      <TableCell>{formatDate(p.paymentDate)}</TableCell>
                      <TableCell>
                        {t.sites.payments.methods[p.method]}
                        {p.referenceNo ? (
                          <Typography component="span" variant="body2" color="text.secondary">
                            {' '}
                            · {p.referenceNo}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'normal !important', minWidth: 160 }}>
                        <Typography variant="body2">{p.bills}</Typography>
                      </TableCell>
                      <TableCell align="right">
                        <MoneyText value={p.amount} strike={p.status === 'VOIDED'} />
                      </TableCell>
                      <TableCell>
                        <Tooltip title={p.voidReason ?? ''}>
                          <span>
                            <StatusChip
                              label={t.payroll.paymentStatuses[p.status]}
                              tone={PAYMENT_TONE[p.status]}
                            />
                          </span>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right">
                        {p.status === 'RECORDED' ? (
                          <Button
                            size="small"
                            color="error"
                            onClick={() => setDialog({ kind: 'voidPayment', payment: p })}
                          >
                            {t.payroll.detail.void}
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
      ) : null}

      {tab === 'drivers' ? (
        <Card>
          <CardTitle
            title={DR.title}
            actions={
              <Button
                variant="outlined"
                startIcon={<Add />}
                onClick={() => setDialog({ kind: 'driver', driver: null })}
              >
                {DR.add}
              </Button>
            }
          />
          {drivers.length === 0 ? (
            <EmptyState title={DR.empty} body={DR.emptyBody} />
          ) : (
            <TableContainer>
              <Table size="small" sx={payTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>{DR.name}</TableCell>
                    <TableCell>{DR.phone}</TableCell>
                    <TableCell>{DR.vehicleNo}</TableCell>
                    <TableCell align="right">{DR.deliveries}</TableCell>
                    <TableCell>{t.payroll.f.status}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {drivers.map((d) => (
                    <TableRow key={d.id} hover sx={{ opacity: d.isActive ? 1 : 0.65 }}>
                      <TableCell>
                        <Typography sx={{ fontWeight: 500 }}>{d.name}</Typography>
                        {d.notes ? (
                          <Typography variant="body2" color="text.secondary">
                            {d.notes}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {d.phone ? (
                          <Box component="a" href={`tel:${d.phone}`} sx={{ color: 'primary.main' }}>
                            {formatPhone(d.phone)}
                          </Box>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>{d.vehicleNo ?? '—'}</TableCell>
                      <TableCell align="right">{d.deliveries}</TableCell>
                      <TableCell>
                        <StatusChip
                          label={d.isActive ? DR.active : DR.archived}
                          tone={d.isActive ? 'success' : 'neutral'}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title={t.common.edit}>
                          <IconButton
                            size="small"
                            aria-label={`${t.common.edit} ${d.name}`}
                            onClick={() => setDialog({ kind: 'driver', driver: d })}
                          >
                            <EditOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={d.isActive ? DR.archive : DR.restore}>
                          <IconButton
                            size="small"
                            aria-label={`${d.isActive ? DR.archive : DR.restore} ${d.name}`}
                            onClick={() => void setDriverActive(d, !d.isActive)}
                          >
                            {d.isActive ? (
                              <ArchiveOutlined fontSize="small" />
                            ) : (
                              <UnarchiveOutlined fontSize="small" />
                            )}
                          </IconButton>
                        </Tooltip>
                        {d.deliveries === 0 ? (
                          <Tooltip title={t.common.delete}>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={`${t.common.delete} ${d.name}`}
                              onClick={() => void removeDriver(d)}
                            >
                              <DeleteOutline fontSize="small" />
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
      ) : null}

      {tab === 'history' ? (
        <DetailSection title={t.history.title}>
          <HistoryTimeline history={history} fieldLabel={historyLabel} formatValue={historyValue} />
        </DetailSection>
      ) : null}

      {dialog?.kind === 'delivery' ? (
        <DeliveryDialog
          supplierId={s.id}
          onClose={() => setDialog(null)}
          onSaved={() => {
            done();
            setTab('deliveries');
          }}
        />
      ) : null}
      {dialog?.kind === 'hire' ? (
        <MachineHireDialog
          supplierId={s.id}
          onClose={() => setDialog(null)}
          onSaved={() => {
            done();
            setTab('hires');
          }}
        />
      ) : null}
      {dialog?.kind === 'pay' ? (
        <SupplierPaymentDialog
          supplier={{ id: s.id, name: s.name }}
          owed={s.owed}
          onClose={() => setDialog(null)}
          onSaved={() => {
            done();
            setTab('payments');
          }}
        />
      ) : null}
      {dialog?.kind === 'driver' ? (
        <DriverDialog
          supplierId={s.id}
          driver={dialog.driver}
          onClose={() => setDialog(null)}
          onSaved={done}
        />
      ) : null}
      {dialog?.kind === 'voidPayment' ? (
        <ReasonDialog
          id={dialog.payment.id}
          title={t.supplierPayments.voidTitle(dialog.payment.paymentNo)}
          subtitle={`${formatLkr(dialog.payment.amount)} · ${t.payroll.dialogs.voidSubtitle}`}
          submitLabel={t.payroll.dialogs.void}
          doneMessage={t.supplierPayments.voided}
          action={voidSupplierPaymentAction}
          onClose={() => setDialog(null)}
          onSaved={done}
        />
      ) : null}
    </Box>
  );
}
