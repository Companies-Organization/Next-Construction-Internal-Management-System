'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { PdfViewerDialog } from '@/components/documents/PdfViewer';
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { MoneyText } from '@/components/MoneyText';
import {
  DOCUMENT_STATUS_TONE,
  DOCUMENT_STATUSES,
  OFFERED_DOCUMENT_TYPES,
  documentActions,
} from '@/lib/documents';
import { formatDateValue } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { t } from '@/lib/strings/en';
import type { DocumentRow } from '@/server/services/document.service';
import { deleteDocumentAction, listDocumentsAction } from './actions';

const S = t.documents;

const exportColumns: ExportColumn<DocumentRow>[] = [
  { header: S.f.number, value: (d) => d.ref, width: 18 },
  { header: S.f.type, value: (d) => S.types[d.type], width: 12 },
  { header: S.f.title, value: (d) => d.title, width: 32 },
  { header: S.f.toClient, value: (d) => d.toName, width: 26 },
  { header: S.f.site, value: (d) => (d.siteNo ? `${d.siteNo} ${d.siteName}` : ''), width: 26 },
  { header: S.f.date, value: (d) => (d.issueDate ? formatDateValue(d.issueDate) : ''), width: 12 },
  { header: S.f.total, value: (d) => formatLkr(d.total), width: 16 },
  { header: S.f.status, value: (d) => S.statuses[d.status], width: 12 },
];

/** The "New" button: one menu entry per document type. */
function NewDocumentMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Button
        variant="contained"
        startIcon={<Add />}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(e.currentTarget)}
      >
        {S.add}
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {OFFERED_DOCUMENT_TYPES.map((type) => (
          <MenuItem
            key={type}
            component={Link}
            href={`/documents/new?type=${type}`}
            onClick={() => setAnchor(null)}
          >
            {S.newTypes[type]}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export function DocumentsTable({ clients }: { clients: { value: string; label: string }[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);
  const [viewing, setViewing] = useState<DocumentRow | null>(null);

  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'issueDate', label: S.f.date, kind: 'dateRange' },
      {
        id: 'type',
        label: S.f.type,
        options: OFFERED_DOCUMENT_TYPES.map((v) => ({ value: v, label: S.types[v] })),
      },
      {
        id: 'status',
        label: S.f.status,
        options: DOCUMENT_STATUSES.map((v) => ({ value: v, label: S.statuses[v] })),
      },
      { id: 'clientId', label: S.f.client, options: clients },
    ],
    [clients],
  );

  const columns = useMemo<MRT_ColumnDef<DocumentRow>[]>(
    () => [
      {
        accessorKey: 'number',
        header: S.f.number,
        Cell: ({ row: { original: d } }) => (
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
              {d.ref || S.statuses.DRAFT}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {S.types[d.type]}
            </Typography>
          </Box>
        ),
      },
      { accessorKey: 'title', header: S.f.title },
      { accessorKey: 'toName', header: S.f.toClient, enableSorting: false },
      {
        accessorKey: 'siteNo',
        header: S.f.site,
        enableSorting: false,
        Cell: ({ row: { original: d } }) =>
          d.siteNo ? `${d.siteNo} · ${d.siteName}` : t.common.notSet,
      },
      {
        accessorKey: 'issueDate',
        header: S.f.date,
        Cell: ({ row: { original: d } }) =>
          d.issueDate ? formatDateValue(d.issueDate) : t.common.notSet,
      },
      {
        accessorKey: 'total',
        header: S.f.total,
        muiTableHeadCellProps: { align: 'right' },
        muiTableBodyCellProps: { align: 'right' },
        Cell: ({ row: { original: d } }) => (
          <MoneyText value={d.total} strike={d.status === 'VOIDED'} />
        ),
      },
      {
        accessorKey: 'status',
        header: S.f.status,
        Cell: ({ row: { original: d } }) => (
          <StatusChip label={S.statuses[d.status]} tone={DOCUMENT_STATUS_TONE[d.status]} />
        ),
      },
    ],
    [],
  );

  const remove = async (d: DocumentRow) => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: d.title,
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteDocumentAction({ id: d.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    setReloadKey((k) => k + 1);
  };

  const rowActions = (d: DocumentRow): RowAction[] => {
    const can = documentActions(d.status, d.type);
    return [
      {
        label: S.viewPdf,
        icon: <PictureAsPdfOutlined />,
        onClick: () => setViewing(d),
      },
      can.edit
        ? {
            label: t.common.edit,
            icon: <EditOutlined />,
            onClick: () => router.push(`/documents/${d.id}`),
          }
        : {
            label: t.common.view,
            icon: <VisibilityOutlined />,
            onClick: () => router.push(`/documents/${d.id}`),
          },
      ...(can.delete
        ? [
            {
              label: t.common.delete,
              icon: <DeleteOutline />,
              onClick: () => void remove(d),
              danger: true,
            },
          ]
        : []),
    ];
  };

  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={S.title}
        subtitle={S.subtitle}
        actions={<NewDocumentMenu />}
      />
      <DataTable<DocumentRow>
        mobileRow={(d) => ({
          name: d.title,
          title: d.title,
          lines: [
            `${d.ref || S.statuses.DRAFT} · ${S.types[d.type]}`,
            [d.toName, d.issueDate ? formatDateValue(d.issueDate) : null]
              .filter(Boolean)
              .join(' · '),
          ],
          value: <MoneyText value={d.total} strike={d.status === 'VOIDED'} />,
          status: <StatusChip label={S.statuses[d.status]} tone={DOCUMENT_STATUS_TONE[d.status]} />,
        })}
        columns={columns}
        fetchPage={listDocumentsAction}
        getRowId={(d) => d.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="documents"
        rowActions={rowActions}
        onRowClick={(d) => setViewing(d)}
        searchPlaceholder={S.searchPlaceholder}
      />
      <PdfViewerDialog
        id={viewing?.id ?? null}
        title={
          viewing
            ? [S.types[viewing.type], viewing.ref, viewing.title].filter(Boolean).join(' · ')
            : ''
        }
        onClose={() => setViewing(null)}
        showOpen
      />
    </>
  );
}
