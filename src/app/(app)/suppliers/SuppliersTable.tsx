'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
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
import { MoneyText } from '@/components/MoneyText';
import { cmpMoney } from '@/lib/site-money';
import { formatPhone } from '@/lib/phone';
import { DISTRICTS, PROVINCES } from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import { SUPPLIER_STATUSES, type SupplierStatus } from '@/lib/suppliers';
import type { SupplierRow } from '@/server/services/supplier.service';
import { deleteSupplierAction, listSuppliersAction } from './actions';

const S = t.suppliers;
export const SUPPLIER_STATUS_TONE: Record<SupplierStatus, 'success' | 'neutral'> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
};

export function SupplierAvatar({ size = 36 }: { size?: number }) {
  return (
    <Avatar
      variant="rounded"
      sx={{
        width: size,
        height: size,
        bgcolor: 'warning.lighter',
        color: 'warning.dark',
        borderRadius: 2,
      }}
    >
      <StorefrontOutlined sx={{ fontSize: size * 0.55 }} />
    </Avatar>
  );
}

const exportColumns: ExportColumn<SupplierRow>[] = [
  { header: S.fields.supplierNo, value: (s) => s.supplierNo, width: 12 },
  { header: S.fields.name, value: (s) => s.name, width: 28 },
  { header: S.fields.type, value: (s) => s.typeName, width: 16 },
  { header: S.fields.ownerName, value: (s) => s.ownerName, width: 22 },
  {
    header: S.fields.phone,
    value: (s) => (s.primaryPhone ? formatPhone(s.primaryPhone) : ''),
    width: 16,
  },
  { header: S.fields.city, value: (s) => s.city, width: 16 },
  { header: S.fields.district, value: (s) => s.district, width: 14 },
  { header: S.fields.province, value: (s) => s.province, width: 14 },
  { header: S.fields.billed, value: (s) => Number(s.billed), width: 14 },
  { header: S.fields.paid, value: (s) => Number(s.paid), width: 14 },
  { header: S.fields.owed, value: (s) => Number(s.owed), width: 14 },
  { header: S.fields.status, value: (s) => S.statuses[s.status], width: 10 },
];

export function SuppliersTable({
  types,
  cities,
}: {
  types: { value: string; label: string }[];
  cities: string[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);

  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'typeId', label: S.fields.type, options: types },
      {
        id: 'owing',
        label: S.owingFilter,
        options: [
          { value: 'yes', label: S.owing.yes },
          { value: 'no', label: S.owing.no },
        ],
      },
      {
        id: 'status',
        label: S.fields.status,
        options: SUPPLIER_STATUSES.map((v) => ({ value: v, label: S.statuses[v] })),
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
    [types, cities],
  );

  const columns = useMemo<MRT_ColumnDef<SupplierRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: S.fields.name,
        Cell: ({ row: { original: s } }) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            <SupplierAvatar />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 500 }} noWrap>
                {s.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {s.supplierNo} · {s.typeName}
              </Typography>
            </Box>
          </Box>
        ),
      },
      {
        accessorKey: 'ownerName',
        header: S.fields.ownerName,
        enableSorting: false,
        Cell: ({ row: { original: s } }) => (
          <Box>
            <Typography>{s.ownerName}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              {s.primaryPhone ? formatPhone(s.primaryPhone) : t.common.notSet}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'city',
        header: S.fields.location,
        Cell: ({ row: { original: s } }) => (
          <Box>
            <Typography>{s.city}</Typography>
            <Typography variant="body2" color="text.secondary">
              {s.district}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'owed',
        header: S.fields.owed,
        Cell: ({ row: { original: s } }) => (
          <MoneyText
            value={s.owed}
            color={cmpMoney(s.owed, '0') > 0 ? 'warning.dark' : 'text.secondary'}
          />
        ),
      },
      {
        accessorKey: 'status',
        header: S.fields.status,
        enableSorting: false,
        Cell: ({ row: { original: s } }) => (
          <StatusChip label={S.statuses[s.status]} tone={SUPPLIER_STATUS_TONE[s.status]} />
        ),
      },
    ],
    [],
  );

  const remove = async (s: SupplierRow) => {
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
    setReloadKey((k) => k + 1);
  };

  const rowActions = (s: SupplierRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/suppliers/${s.id}`),
    },
    {
      label: t.common.edit,
      icon: <EditOutlined />,
      onClick: () => router.push(`/suppliers/${s.id}/edit`),
    },
    {
      label: t.common.delete,
      icon: <DeleteOutline />,
      onClick: () => void remove(s),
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
          <LinkButton href="/suppliers/new" variant="contained" startIcon={<Add />}>
            {S.add}
          </LinkButton>
        }
      />
      <DataTable<SupplierRow>
        mobileRow={(s) => ({
          name: s.name,
          leading: <SupplierAvatar />,
          title: s.name,
          lines: [
            `${s.supplierNo} · ${s.typeName}`,
            [s.ownerName, s.city].filter(Boolean).join(' · '),
          ],
          value: (
            <MoneyText
              value={s.owed}
              color={cmpMoney(s.owed, '0') > 0 ? 'warning.dark' : 'text.secondary'}
            />
          ),
          status: <StatusChip label={S.statuses[s.status]} tone={SUPPLIER_STATUS_TONE[s.status]} />,
          phone: s.primaryPhone,
        })}
        columns={columns}
        fetchPage={listSuppliersAction}
        getRowId={(s) => s.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="suppliers"
        rowActions={rowActions}
        onRowClick={(s) => router.push(`/suppliers/${s.id}`)}
        searchPlaceholder={S.searchPlaceholder}
      />
    </>
  );
}
