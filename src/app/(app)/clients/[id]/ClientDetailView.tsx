'use client';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DetailList } from '@/components/DetailList';
import { DetailSection } from '@/components/DetailSection';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { LinkButton } from '@/components/LinkButton';
import { countryName } from '@/lib/countries';
import { formatDate } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { t } from '@/lib/strings/en';
import type { HistoryEntry } from '@/server/services/audit.service';
import type { ClientDetail } from '@/server/services/client.service';
import type { ClientSiteSummary } from '@/server/services/site.service';
import { deleteClientAction } from '../actions';
import { ClientAvatar, CLIENT_STATUS_TONE } from '../ClientsTable';
import type { PortalUserRow } from '@/server/services/portal-user.service';
import { ClientSites } from './ClientSites';
import { PortalAccessCard } from './PortalAccessCard';

const S = t.clients;

const HISTORY_LABELS: Record<string, string> = {
  ...(S.fields as Record<string, string>),
  addressLine: S.fields.address,
};
const historyLabel = (field: string) => HISTORY_LABELS[field] ?? field;
const historyValue = (field: string, v: unknown): string | undefined => {
  if (field === 'clientType' && (v === 'INDIVIDUAL' || v === 'COMPANY')) return S.types[v];
  if (field === 'origin' && (v === 'LOCAL' || v === 'FOREIGN')) return S.originsShort[v];
  if (field === 'status' && (v === 'ACTIVE' || v === 'INACTIVE')) return S.statuses[v];
  return undefined;
};

export function ClientDetailView({
  client: c,
  history,
  sites,
  portalUsers,
}: {
  client: ClientDetail;
  history: HistoryEntry[];
  sites: ClientSiteSummary;
  portalUsers: PortalUserRow[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [tab, setTab] = useState<'details' | 'history'>('details');
  const isCompany = c.clientType === 'COMPANY';
  const isLocal = c.origin === 'LOCAL';
  const mainPhone = c.phones[0];

  const remove = async () => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: S.deleteHeading(c.displayName),
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteClientAction({ id: c.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    router.push('/clients');
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <ClientAvatar c={c} size={72} />
          <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {c.displayName}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={c.clientNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={S.statuses[c.status]} tone={CLIENT_STATUS_TONE[c.status]} />
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {S.types[c.clientType]} ·{' '}
              {isLocal ? S.originsShort.LOCAL : countryName(c.countryCode)}
              {isCompany ? ` · ${c.firstName} ${c.lastName}` : ''}
              {mainPhone ? ` · ${formatPhone(mainPhone.number)}` : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteOutline />}
              onClick={() => void remove()}
            >
              {t.common.delete}
            </Button>
            <LinkButton
              href={`/clients/${c.id}/edit`}
              variant="contained"
              startIcon={<EditOutlined />}
            >
              {t.common.edit}
            </LinkButton>
          </Box>
        </Box>
        <Divider />
        <Tabs value={tab} onChange={(_e, v: 'details' | 'history') => setTab(v)} sx={{ px: 2 }}>
          <Tab value="details" label={t.employees.tabs.details} />
          <Tab value="history" label={`${t.history.title} (${history.length})`} />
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
          <DetailSection title={S.sections.identity}>
            <DetailList
              items={[
                ...(isCompany
                  ? [
                      { label: S.fields.companyName, value: c.companyName },
                      { label: S.fields.businessRegNo, value: c.businessRegNo },
                      { label: S.fields.contactPerson, value: `${c.firstName} ${c.lastName}` },
                      { label: S.fields.contactDesignation, value: c.contactDesignation },
                    ]
                  : [
                      { label: S.fields.firstName, value: c.firstName },
                      { label: S.fields.lastName, value: c.lastName },
                    ]),
                { label: S.fields.origin, value: S.originsShort[c.origin] },
                { label: S.fields.country, value: countryName(c.countryCode) },
                isLocal
                  ? { label: S.fields.nic, value: c.nic }
                  : { label: S.fields.passportNo, value: c.passportNo },
                { label: S.fields.created, value: formatDate(c.createdAt) },
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.contact}>
            <DetailList
              columns={1}
              items={[
                {
                  label: S.fields.phones,
                  value: (
                    <Box component="span" sx={{ display: 'grid', gap: 0.25 }}>
                      {c.phones.map((p) => (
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
                {
                  label: S.fields.emails,
                  value: c.emails.length ? (
                    <Box component="span" sx={{ display: 'grid', gap: 0.25 }}>
                      {c.emails.map((e) => (
                        <Box
                          key={e}
                          component="a"
                          href={`mailto:${e}`}
                          sx={{ color: 'primary.main' }}
                        >
                          {e}
                        </Box>
                      ))}
                    </Box>
                  ) : null,
                },
              ]}
            />
          </DetailSection>
          <DetailSection title={S.sections.address}>
            <DetailList
              items={
                isLocal
                  ? [
                      { label: S.fields.address, value: c.addressLine },
                      { label: S.fields.city, value: c.city },
                      { label: S.fields.district, value: c.district },
                      { label: S.fields.province, value: c.province },
                    ]
                  : [
                      {
                        label: S.fields.addressForeign,
                        value: (
                          <Box component="span" sx={{ whiteSpace: 'pre-wrap' }}>
                            {c.addressLine}
                          </Box>
                        ),
                      },
                      { label: S.fields.city, value: c.city },
                      { label: S.fields.country, value: countryName(c.countryCode) },
                    ]
              }
            />
          </DetailSection>
          <DetailSection title={S.sections.notes}>
            <Typography
              sx={{ whiteSpace: 'pre-wrap' }}
              color={c.notes ? 'text.primary' : 'text.secondary'}
            >
              {c.notes || '—'}
            </Typography>
          </DetailSection>
          <ClientSites clientId={c.id} summary={sites} />
          <PortalAccessCard
            clientId={c.id}
            clientNo={c.clientNo}
            clientName={c.displayName}
            users={portalUsers}
            canCreate={c.status === 'ACTIVE'}
          />
        </Box>
      ) : (
        <DetailSection title={t.history.title}>
          <HistoryTimeline history={history} fieldLabel={historyLabel} formatValue={historyValue} />
        </DetailSection>
      )}
    </Box>
  );
}
