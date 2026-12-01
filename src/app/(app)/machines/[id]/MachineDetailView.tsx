'use client';
import BuildOutlined from '@mui/icons-material/BuildOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import MuiLink from '@mui/material/Link';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { DetailList } from '@/components/DetailList';
import { DetailSection } from '@/components/DetailSection';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { LinkButton } from '@/components/LinkButton';
import { MachineThumb } from '@/components/MachineThumb';
import { MoneyText } from '@/components/MoneyText';
import { fileUrl } from '@/lib/files';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { isInService, type MachineStatus } from '@/lib/machines';
import { MACHINE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { HistoryEntry } from '@/server/services/audit.service';
import type { MachineDetail, MachineFormOptions } from '@/server/services/machine.service';
import { deleteMachineAction } from '../actions';
import { locationText, meterText } from '../MachinesTable';
import { MaintenanceDialog, MoveDialog, StatusDialog } from './MachineDialogs';

const M = t.machines;
type TabKey = 'overview' | 'movements' | 'maintenance' | 'status' | 'history';
const TABLE_SX = {
  '& th': { bgcolor: 'tableHead', fontWeight: 500, whiteSpace: 'nowrap' },
  '& td, & th': { py: 1.25 },
};

function SimpleTable({
  head,
  children,
  empty,
}: {
  head: ReactNode;
  children: ReactNode;
  empty?: string | false;
}) {
  if (empty) return <EmptyState title={empty} />;
  return (
    <TableContainer>
      <Table size="small" sx={TABLE_SX}>
        <TableHead>
          <TableRow>{head}</TableRow>
        </TableHead>
        <TableBody>{children}</TableBody>
      </Table>
    </TableContainer>
  );
}

const statusLabel = (s: MachineStatus | null) => (s ? M.statuses[s] : '—');
const historyLabel = (f: string) => M.history[f] ?? (M.fields as Record<string, string>)[f] ?? f;
const historyValue = (f: string, v: unknown): string | undefined => {
  if (f === 'status' && typeof v === 'string' && v in M.statuses)
    return M.statuses[v as MachineStatus];
  if (f === 'purchasePrice' && typeof v === 'string') return formatLkr(v);
  if (f === 'meterUnit' && typeof v === 'string' && v in M.meterUnits)
    return M.meterUnits[v as keyof typeof M.meterUnits];
  return undefined;
};

export function MachineDetailView({
  machine: m,
  options,
  history,
}: {
  machine: MachineDetail;
  options: MachineFormOptions;
  history: HistoryEntry[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [tab, setTab] = useState<TabKey>('overview');
  const [dialog, setDialog] = useState<null | 'move' | 'maintenance' | 'status'>(null);
  const inService = isInService(m.status);
  const writtenOff = m.status === 'LOST' || m.status === 'DISPOSED';
  const unit = M.meterShort[m.meterUnit];

  const saved = () => {
    setDialog(null);
    router.refresh();
  };

  const remove = async () => {
    const ok = await confirm({
      title: M.deleteTitle,
      heading: M.deleteHeading(m.name),
      body: M.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteMachineAction({ id: m.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(M.deleted);
    router.push('/machines');
    router.refresh();
  };

  const where =
    m.locationType === 'SITE' && m.siteId ? (
      <MuiLink component={Link} href={`/sites/${m.siteId}`} underline="hover">
        {locationText(m)}
      </MuiLink>
    ) : (
      locationText(m)
    );

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <MachineThumb photoFileId={m.photoFileId} size={64} />
          <Box sx={{ flex: '1 1 300px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {m.name}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={m.machineNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={M.statuses[m.status]} tone={MACHINE_STATUS_TONE[m.status]} />
              {m.serviceDue ? <StatusChip label={M.serviceDue} tone="warning" /> : null}
              {m.waitingToReturn ? (
                <Tooltip title={M.waitingToReturnHelp}>
                  <span>
                    <StatusChip label={M.waitingToReturn} tone="warning" />
                  </span>
                </Tooltip>
              ) : null}
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {m.categoryName}
              {m.brand ? ` · ${[m.brand, m.model].filter(Boolean).join(' ')}` : ''} ·{' '}
              {m.status === 'MISSING' || m.status === 'LOST' ? (
                <>
                  {M.lastSeenAt('')}
                  {where}
                </>
              ) : (
                where
              )}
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
              href={`/machines/${m.id}/edit`}
              variant="outlined"
              startIcon={<EditOutlined />}
            >
              {t.common.edit}
            </LinkButton>
            {!writtenOff ? (
              <Button
                variant="outlined"
                startIcon={<SwapHorizOutlined />}
                onClick={() => setDialog('status')}
              >
                {M.status.button}
              </Button>
            ) : null}
            {inService ? (
              <>
                <Button
                  variant="outlined"
                  startIcon={<BuildOutlined />}
                  onClick={() => setDialog('maintenance')}
                >
                  {M.maintenance.button}
                </Button>
                <Button
                  variant="contained"
                  startIcon={<LocalShippingOutlined />}
                  onClick={() => setDialog('move')}
                >
                  {M.move.button}
                </Button>
              </>
            ) : null}
          </Box>
        </Box>
        <Divider />
        <Tabs
          value={tab}
          onChange={(_e, v: TabKey) => setTab(v)}
          variant="scrollable"
          allowScrollButtonsMobile
          sx={{ px: 2 }}
        >
          <Tab value="overview" label={M.tabs.overview} />
          <Tab value="movements" label={`${M.tabs.movements} (${m.movements.length})`} />
          <Tab value="maintenance" label={`${M.tabs.maintenance} (${m.maintenance.length})`} />
          <Tab value="status" label={`${M.tabs.status} (${m.statusEvents.length})`} />
          <Tab value="history" label={`${M.tabs.history} (${history.length})`} />
        </Tabs>
      </Card>

      {writtenOff ? <Alert severity="warning">{M.status.writtenOff}</Alert> : null}

      {tab === 'overview' ? (
        <Box
          sx={{
            display: 'grid',
            gap: 2.5,
            gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
            alignItems: 'start',
          }}
        >
          <DetailSection title={M.sections.machine}>
            <DetailList
              items={[
                { label: M.fields.category, value: m.categoryName },
                { label: M.fields.brand, value: m.brand },
                { label: M.fields.model, value: m.model },
                { label: M.fields.serialNo, value: m.serialNo },
                { label: M.fields.registrationNo, value: m.registrationNo },
                { label: M.fields.location, value: where },
                {
                  label: M.fields.meterReading,
                  value: meterText(m) || (m.meterUnit === 'NONE' ? M.meterUnits.NONE : '—'),
                },
                {
                  label: M.fields.nextService,
                  value:
                    [
                      formatDate(m.nextServiceDate),
                      m.nextServiceMeter
                        ? `${Number(m.nextServiceMeter).toLocaleString('en-LK')} ${unit}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' or ') || null,
                },
              ]}
            />
          </DetailSection>
          <DetailSection title={M.costs.title}>
            <DetailList
              columns={1}
              items={[
                { label: M.costs.purchase, value: <MoneyText value={m.costs.purchase} /> },
                { label: M.costs.maintenance, value: <MoneyText value={m.costs.maintenance} /> },
                {
                  label: M.costs.total,
                  value: (
                    <strong>
                      <MoneyText value={m.costs.total} />
                    </strong>
                  ),
                },
              ]}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              {M.costs.fuelLater}
            </Typography>
          </DetailSection>
          <DetailSection title={M.sections.purchase}>
            <DetailList
              items={[
                { label: M.fields.purchaseDate, value: formatDate(m.purchaseDate) },
                {
                  label: M.fields.purchasePrice,
                  value: m.purchasePrice ? <MoneyText value={m.purchasePrice} /> : null,
                },
                {
                  label: M.charge.chargedTo,
                  value: m.chargedTo ?? M.charge.none,
                },
                { label: M.fields.purchasedFrom, value: m.purchasedFrom },
                { label: M.fields.purchaseLocation, value: m.purchaseLocation },
                { label: M.fields.warrantyUntil, value: formatDate(m.warrantyUntil) },
              ]}
            />
          </DetailSection>
          <DetailSection title={M.sections.notes}>
            <DetailList
              columns={1}
              items={[
                { label: M.fields.conditionNotes, value: m.conditionNotes },
                {
                  label: M.fields.notes,
                  value: m.notes ? (
                    <Box component="span" sx={{ whiteSpace: 'pre-wrap' }}>
                      {m.notes}
                    </Box>
                  ) : null,
                },
              ]}
            />
            {m.photoFileIds.length ? (
              <Box
                sx={{
                  mt: 2,
                  display: 'grid',
                  gap: 1,
                  gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                }}
              >
                {m.photoFileIds.map((id, i) => (
                  <Box
                    key={id}
                    component="a"
                    href={fileUrl(id)}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${M.fields.photos} ${i + 1}`}
                    sx={{
                      aspectRatio: '4 / 3',
                      borderRadius: 2,
                      overflow: 'hidden',
                      border: 1,
                      borderColor: 'divider',
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file */}
                    <img
                      loading="lazy"
                      decoding="async"
                      src={fileUrl(id)}
                      alt=""
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  </Box>
                ))}
              </Box>
            ) : null}
          </DetailSection>
        </Box>
      ) : null}

      {tab === 'movements' ? (
        <Card>
          <SimpleTable
            empty={!m.movements.length && M.movements.empty}
            head={
              <>
                <TableCell>{M.move.date}</TableCell>
                <TableCell>{M.events.from}</TableCell>
                <TableCell>{M.events.to}</TableCell>
                <TableCell>{M.move.movedBy}</TableCell>
                <TableCell>{M.move.reason}</TableCell>
                <TableCell>{M.events.by}</TableCell>
              </>
            }
          >
            {m.movements.map((mv) => (
              <TableRow key={mv.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(mv.movedOn)}</TableCell>
                <TableCell>{mv.from ?? '—'}</TableCell>
                <TableCell sx={{ fontWeight: 500 }}>{mv.to}</TableCell>
                <TableCell>{mv.movedBy ?? '—'}</TableCell>
                <TableCell>{mv.reason ?? '—'}</TableCell>
                <TableCell>{mv.recordedBy ?? '—'}</TableCell>
              </TableRow>
            ))}
          </SimpleTable>
        </Card>
      ) : null}

      {tab === 'maintenance' ? (
        <Card>
          <SimpleTable
            empty={!m.maintenance.length && M.maintenance.empty}
            head={
              <>
                <TableCell>{M.maintenance.date}</TableCell>
                <TableCell>{M.maintenance.type}</TableCell>
                <TableCell>{M.maintenance.description}</TableCell>
                <TableCell align="right">{M.maintenance.cost}</TableCell>
                <TableCell>{M.maintenance.chargedTo}</TableCell>
                <TableCell>{M.maintenance.meterReading}</TableCell>
                <TableCell>{M.fields.nextService}</TableCell>
                <TableCell />
              </>
            }
          >
            {m.maintenance.map((x) => (
              <TableRow key={x.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(x.date)}</TableCell>
                <TableCell>{M.maintenanceTypes[x.type]}</TableCell>
                <TableCell>
                  {x.description}
                  {x.vendor ? (
                    <Typography variant="body2" color="text.secondary">
                      {x.vendor}
                    </Typography>
                  ) : null}
                </TableCell>
                <TableCell align="right">
                  <MoneyText value={x.cost} />
                </TableCell>
                <TableCell>{x.chargedTo ?? '—'}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {x.meterReading ? `${x.meterReading} ${unit}` : '—'}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {[
                    formatDate(x.nextServiceDate),
                    x.nextServiceMeter ? `${x.nextServiceMeter} ${unit}` : '',
                  ]
                    .filter(Boolean)
                    .join(' / ') || '—'}
                </TableCell>
                <TableCell>
                  {x.billFileId ? (
                    <Button
                      size="small"
                      href={fileUrl(x.billFileId)}
                      target="_blank"
                      rel="noopener"
                    >
                      {M.maintenance.bill}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
            {m.maintenance.length ? (
              <TableRow sx={{ '& td': { fontWeight: 600, borderBottom: 0 } }}>
                <TableCell colSpan={3}>{M.maintenance.total}</TableCell>
                <TableCell align="right">
                  <MoneyText value={m.costs.maintenance} />
                </TableCell>
                <TableCell colSpan={4} />
              </TableRow>
            ) : null}
          </SimpleTable>
        </Card>
      ) : null}

      {tab === 'status' ? (
        <Card>
          <SimpleTable
            head={
              <>
                <TableCell>{M.status.date}</TableCell>
                <TableCell>{M.events.from}</TableCell>
                <TableCell>{M.events.to}</TableCell>
                <TableCell>{M.events.reason}</TableCell>
                <TableCell>{M.events.by}</TableCell>
              </>
            }
          >
            {m.statusEvents.map((e) => (
              <TableRow key={e.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(e.date)}</TableCell>
                <TableCell>{statusLabel(e.fromStatus)}</TableCell>
                <TableCell>
                  <StatusChip
                    label={M.statuses[e.toStatus]}
                    tone={MACHINE_STATUS_TONE[e.toStatus]}
                  />
                </TableCell>
                <TableCell>
                  {e.reason ?? '—'}
                  {e.lastSeen ? (
                    <Typography variant="body2" color="text.secondary">
                      {M.events.lastSeen}: {e.lastSeen}
                    </Typography>
                  ) : null}
                  {e.disposalValue ? (
                    <Typography variant="body2" color="text.secondary">
                      {M.events.disposalValue}: {formatLkr(e.disposalValue)}
                    </Typography>
                  ) : null}
                </TableCell>
                <TableCell>{e.recordedBy ?? '—'}</TableCell>
              </TableRow>
            ))}
          </SimpleTable>
        </Card>
      ) : null}

      {tab === 'history' ? (
        <DetailSection title={t.history.title}>
          <HistoryTimeline history={history} fieldLabel={historyLabel} formatValue={historyValue} />
        </DetailSection>
      ) : null}

      {dialog === 'move' ? (
        <MoveDialog machine={m} options={options} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog === 'maintenance' ? (
        <MaintenanceDialog machine={m} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog === 'status' ? (
        <StatusDialog
          machine={m}
          options={options}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      ) : null}
    </Box>
  );
}
