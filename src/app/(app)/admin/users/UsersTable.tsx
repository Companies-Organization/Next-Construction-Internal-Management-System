'use client';
import { PersonAvatar } from '@/components/PersonAvatar';
import Add from '@mui/icons-material/Add';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import CheckCircleOutlineOutlined from '@mui/icons-material/CheckCircleOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useMemo, useState } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { initials } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { ROLE_LABELS, STAFF_ROLES } from '@/lib/auth/roles';
import { formatDate, formatDateTime } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { UserRow } from '@/server/services/user.service';
import { listUsersAction, setUserActiveAction } from './actions';
import { ResetPasswordDialog } from './ResetPasswordDialog';
import { UserFormDialog } from './UserFormDialog';

function StatusCell({ u }: { u: UserRow }) {
  return (
    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
      {u.isActive ? (
        <StatusChip label={t.users.active} tone="success" />
      ) : (
        <StatusChip label={t.users.disabled} tone="error" />
      )}
      {u.locked ? <StatusChip label={t.users.locked} tone="warning" /> : null}
      {u.mustChangePassword ? <StatusChip label={t.users.mustChangeShort} tone="primary" /> : null}
    </Box>
  );
}

const FILTERS: FilterDef[] = [
  {
    id: 'role',
    label: t.users.role,
    options: STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
  },
  {
    id: 'isActive',
    label: t.users.status,
    options: [
      { value: 'true', label: t.users.active },
      { value: 'false', label: t.users.disabled },
    ],
  },
];

const exportColumns: ExportColumn<UserRow>[] = [
  { header: t.users.fullName, value: (u) => u.fullName, width: 28 },
  { header: t.users.username, value: (u) => u.username, width: 18 },
  { header: t.users.email, value: (u) => u.email, width: 28 },
  { header: t.users.phone, value: (u) => u.phone, width: 16 },
  { header: t.users.role, value: (u) => ROLE_LABELS[u.role], width: 16 },
  { header: t.users.status, value: (u) => (u.isActive ? t.users.active : t.users.disabled) },
  { header: t.users.lastLogin, value: (u) => formatDateTime(u.lastLoginAt), width: 18 },
  { header: t.users.created, value: (u) => formatDateTime(u.createdAt), width: 18 },
];

type DialogState =
  { kind: 'create' } | { kind: 'edit'; user: UserRow } | { kind: 'reset'; user: UserRow } | null;

export function UsersTable({ currentUserId }: { currentUserId: string }) {
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => setReloadKey((k) => k + 1);
  const closeDialog = () => setDialog(null);
  const savedDialog = () => {
    setDialog(null);
    reload();
  };

  const columns = useMemo<MRT_ColumnDef<UserRow>[]>(
    () => [
      {
        accessorKey: 'fullName',
        header: t.users.profile,
        Cell: ({ row }) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            <Avatar
              sx={{
                width: 36,
                height: 36,
                fontSize: 13,
                fontWeight: 600,
                bgcolor: 'primary.lighter',
                color: 'primary.dark',
              }}
            >
              {initials(row.original.fullName)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
                {row.original.fullName}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {row.original.username}
              </Typography>
            </Box>
          </Box>
        ),
      },
      {
        accessorKey: 'role',
        header: t.users.role,
        Cell: ({ row }) => ROLE_LABELS[row.original.role],
      },
      {
        accessorKey: 'email',
        header: t.users.email,
        Cell: ({ row }) => row.original.email ?? <Typography color="text.disabled">—</Typography>,
      },
      {
        accessorKey: 'phone',
        header: t.users.phone,
        enableSorting: false,
        Cell: ({ row }) => row.original.phone ?? <Typography color="text.disabled">—</Typography>,
      },
      {
        accessorKey: 'lastLoginAt',
        header: t.users.lastLogin,
        Cell: ({ row }) =>
          row.original.lastLoginAt ? (
            <Box>
              <Typography variant="body1">{formatDate(row.original.lastLoginAt)}</Typography>
              <Typography variant="body2" color="text.secondary">
                {formatDateTime(row.original.lastLoginAt).slice(11)}
              </Typography>
            </Box>
          ) : (
            <Typography color="text.secondary">{t.common.never}</Typography>
          ),
      },
      {
        accessorKey: 'createdAt',
        header: t.users.created,
        Cell: ({ row }) => formatDate(row.original.createdAt),
      },
      {
        accessorKey: 'isActive',
        header: t.users.status,
        Cell: ({ row }) => <StatusCell u={row.original} />,
      },
    ],
    [],
  );

  const toggleActive = async (u: UserRow) => {
    const disabling = u.isActive;
    const ok = await confirm({
      title: disabling ? t.users.disableUser : t.users.enableUser,
      heading: disabling ? t.users.disableTitle(u.fullName) : t.users.enableTitle(u.fullName),
      body: disabling ? t.users.disableBody : t.users.enableBody,
      confirmLabel: disabling ? t.users.disable : t.users.enable,
      destructive: disabling,
    });
    if (!ok) return;
    const res = await setUserActiveAction({ id: u.id, isActive: !disabling });
    if (!res.ok) return notify.error(res.error);
    notify.success(disabling ? t.users.disabled_ok : t.users.enabled_ok);
    reload();
  };

  const rowActions = (u: UserRow): RowAction[] => {
    const items: RowAction[] = [
      {
        label: t.common.edit,
        icon: <EditOutlined />,
        onClick: () => setDialog({ kind: 'edit', user: u }),
      },
      {
        label: t.users.resetPassword,
        icon: <KeyOutlined />,
        onClick: () => setDialog({ kind: 'reset', user: u }),
      },
    ];
    if (u.id !== currentUserId) {
      items.push(
        u.isActive
          ? {
              label: t.users.disable,
              icon: <BlockOutlined />,
              onClick: () => void toggleActive(u),
              danger: true,
            }
          : {
              label: t.users.enable,
              icon: <CheckCircleOutlineOutlined />,
              onClick: () => void toggleActive(u),
            },
      );
    }
    return items;
  };

  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={t.users.title}
        subtitle={t.users.subtitle}
        actions={
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => setDialog({ kind: 'create' })}
          >
            {t.users.add}
          </Button>
        }
      />
      <DataTable<UserRow>
        mobileRow={(u) => ({
          name: u.fullName,
          leading: <PersonAvatar name={u.fullName} />,
          title: u.fullName,
          lines: [
            `${u.username} · ${ROLE_LABELS[u.role]}`,
            u.email,
            `${t.users.lastLogin}: ${u.lastLoginAt ? formatDateTime(u.lastLoginAt) : t.common.never}`,
          ],
          status: <StatusCell u={u} />,
          phone: u.phone,
        })}
        columns={columns}
        fetchPage={listUsersAction}
        getRowId={(u) => u.id}
        reloadKey={reloadKey}
        filters={FILTERS}
        exportColumns={exportColumns}
        exportFileName={t.users.exportFile}
        rowActions={rowActions}
        searchPlaceholder={t.users.searchPlaceholder}
        hiddenColumns={['phone', 'createdAt']}
      />
      {dialog?.kind === 'create' ? (
        <UserFormDialog user={null} onClose={closeDialog} onSaved={savedDialog} />
      ) : null}
      {dialog?.kind === 'edit' ? (
        <UserFormDialog user={dialog.user} onClose={closeDialog} onSaved={savedDialog} />
      ) : null}
      {dialog?.kind === 'reset' ? (
        <ResetPasswordDialog user={dialog.user} onClose={closeDialog} onSaved={savedDialog} />
      ) : null}
    </>
  );
}
