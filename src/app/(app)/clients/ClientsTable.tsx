'use client';
import Add from '@mui/icons-material/Add';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { LinkButton } from '@/components/LinkButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { CLIENT_ORIGINS, CLIENT_STATUSES, CLIENT_TYPES, type ClientStatus } from '@/lib/clients';
import { countryName } from '@/lib/countries';
import { formatDate } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { DISTRICTS, PROVINCES } from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import type { ClientRow } from '@/server/services/client.service';
import { deleteClientAction, listClientsAction } from './actions';

const S = t.clients;
export const CLIENT_STATUS_TONE: Record<ClientStatus, 'success' | 'neutral'> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
};

/** Company logo placeholder or person initials. */
export function ClientAvatar({
  c,
  size = 36,
}: {
  c: Pick<ClientRow, 'clientType' | 'displayName'>;
  size?: number;
}) {
  if (c.clientType === 'COMPANY') {
    return (
      <Avatar
        variant="rounded"
        sx={{
          width: size,
          height: size,
          bgcolor: 'secondary.lighter',
          color: 'secondary.dark',
          borderRadius: 2,
        }}
      >
        <ApartmentOutlined sx={{ fontSize: size * 0.55 }} />
      </Avatar>
    );
  }
  return <PersonAvatar name={c.displayName} size={size} />;
}

const locationText = (c: ClientRow) =>
  c.origin === 'LOCAL'
    ? [c.city, c.district].filter(Boolean).join(', ')
    : [c.city, countryName(c.countryCode)].filter(Boolean).join(', ');

const exportColumns: ExportColumn<ClientRow>[] = [
  { header: S.fields.clientNo, value: (c) => c.clientNo, width: 12 },
  { header: S.fields.clientType, value: (c) => S.types[c.clientType], width: 12 },
  { header: S.fields.companyName, value: (c) => c.companyName, width: 28 },
  { header: S.fields.firstName, value: (c) => c.firstName, width: 16 },
  { header: S.fields.lastName, value: (c) => c.lastName, width: 16 },
  { header: S.fields.origin, value: (c) => S.originsShort[c.origin], width: 10 },
  { header: S.fields.country, value: (c) => countryName(c.countryCode), width: 18 },
  { header: S.fields.nic, value: (c) => c.nic, width: 14 },
  { header: S.fields.passportNo, value: (c) => c.passportNo, width: 14 },
  {
    header: S.fields.phone,
    value: (c) => (c.primaryPhone ? formatPhone(c.primaryPhone) : ''),
    width: 16,
  },
  { header: S.fields.email, value: (c) => c.primaryEmail, width: 26 },
  { header: S.fields.city, value: (c) => c.city, width: 16 },
  { header: S.fields.district, value: (c) => c.district, width: 14 },
  { header: S.fields.province, value: (c) => c.province, width: 14 },
  { header: S.fields.status, value: (c) => S.statuses[c.status], width: 10 },
  { header: S.fields.created, value: (c) => formatDate(c.createdAt), width: 12 },
];

export function ClientsTable({ countries, cities }: { countries: string[]; cities: string[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'clientType',
        label: S.fields.clientType,
        options: CLIENT_TYPES.map((v) => ({ value: v, label: S.types[v] })),
      },
      {
        id: 'origin',
        label: S.fields.origin,
        options: CLIENT_ORIGINS.map((v) => ({ value: v, label: S.originsShort[v] })),
      },
      {
        id: 'status',
        label: S.fields.status,
        options: CLIENT_STATUSES.map((v) => ({ value: v, label: S.statuses[v] })),
      },
      {
        id: 'countryCode',
        label: S.fields.country,
        options: countries.map((v) => ({ value: v, label: countryName(v) })),
      },
      {
        id: 'province',
        label: S.fields.province,
        options: PROVINCES.map((v) => ({ value: v, label: v })),
      },
      {
        id: 'district',
        label: S.fields.district,
        options: DISTRICTS.map((v) => ({ value: v, label: v })),
      },
      { id: 'city', label: S.fields.city, options: cities.map((v) => ({ value: v, label: v })) },
    ],
    [countries, cities],
  );

  const columns = useMemo<MRT_ColumnDef<ClientRow>[]>(
    () => [
      {
        accessorKey: 'displayName',
        header: S.fields.name,
        Cell: ({ row: { original: c } }) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            <ClientAvatar c={c} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
                {c.displayName}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {c.clientNo}
                {c.clientType === 'COMPANY' ? ` · ${c.firstName} ${c.lastName}` : ''}
              </Typography>
            </Box>
          </Box>
        ),
      },
      {
        accessorKey: 'primaryPhone',
        header: S.fields.phone,
        enableSorting: false,
        Cell: ({ row: { original: c } }) => (
          <Box>
            <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
              {c.primaryPhone ? formatPhone(c.primaryPhone) : t.common.notSet}
            </Typography>
            {c.primaryEmail ? (
              <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 220 }}>
                {c.primaryEmail}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'city',
        header: S.fields.location,
        Cell: ({ row: { original: c } }) => (
          <Box>
            <Typography variant="body1">{locationText(c) || t.common.notSet}</Typography>
            <Typography variant="body2" color="text.secondary">
              {S.originsShort[c.origin]}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'nic',
        header: S.fields.idNumber,
        enableSorting: false,
        Cell: ({ row: { original: c } }) => c.nic ?? c.passportNo ?? t.common.notSet,
      },
      {
        accessorKey: 'createdAt',
        header: S.fields.created,
        Cell: ({ row }) => formatDate(row.original.createdAt),
      },
      {
        accessorKey: 'status',
        header: S.fields.status,
        Cell: ({ row: { original: c } }) => (
          <StatusChip label={S.statuses[c.status]} tone={CLIENT_STATUS_TONE[c.status]} />
        ),
      },
    ],
    [],
  );

  const remove = async (c: ClientRow) => {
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
    setReloadKey((k) => k + 1);
  };

  const rowActions = (c: ClientRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/clients/${c.id}`),
    },
    {
      label: t.common.edit,
      icon: <EditOutlined />,
      onClick: () => router.push(`/clients/${c.id}/edit`),
    },
    {
      label: t.common.delete,
      icon: <DeleteOutline />,
      onClick: () => void remove(c),
      danger: true,
    },
  ];

  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={S.title}
        subtitle={S.subtitle}
        actions={
          <LinkButton href="/clients/new" variant="contained" startIcon={<Add />}>
            {S.add}
          </LinkButton>
        }
      />
      <DataTable<ClientRow>
        mobileRow={(c) => ({
          name: c.displayName,
          leading: <ClientAvatar c={c} />,
          title: c.displayName,
          lines: [
            c.clientType === 'COMPANY'
              ? `${c.clientNo} · ${c.firstName} ${c.lastName}`
              : c.clientNo,
            locationText(c),
          ],
          status: <StatusChip label={S.statuses[c.status]} tone={CLIENT_STATUS_TONE[c.status]} />,
          phone: c.primaryPhone,
        })}
        columns={columns}
        fetchPage={listClientsAction}
        getRowId={(c) => c.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="clients"
        rowActions={rowActions}
        onRowClick={(c) => router.push(`/clients/${c.id}`)}
        searchPlaceholder={S.searchPlaceholder}
        hiddenColumns={['nic', 'createdAt']}
      />
    </>
  );
}
