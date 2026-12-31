'use client';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowForward from '@mui/icons-material/ArrowForward';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import FilterListRounded from '@mui/icons-material/FilterListRounded';
import MoreVert from '@mui/icons-material/MoreVert';
import SearchRounded from '@mui/icons-material/SearchRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputBase from '@mui/material/InputBase';
import ListItemIcon from '@mui/material/ListItemIcon';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import PaginationItem from '@mui/material/PaginationItem';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import {
  MaterialReactTable,
  MRT_ShowHideColumnsButton,
  MRT_ToggleDensePaddingButton,
  useMaterialReactTable,
  type MRT_ColumnDef,
  type MRT_PaginationState,
  type MRT_RowData,
  type MRT_SortingState,
} from 'material-react-table';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import type { ActionResult } from '@/lib/action-result';
import { nextSorting } from '@/lib/list-sort';
import { t } from '@/lib/strings/en';
import type { ListQuery, ListResult } from '@/lib/validation/list-query';
import { exportToExcel, type ExportColumn } from './export-excel';
import { FilterPanel, rangeChipLabel, type FilterDef, type FilterState } from './FilterPanel';
import { MobileList, type MobileRow } from './MobileList';

export type { FilterDef } from './FilterPanel';
export type { MobileRow } from './MobileList';

export interface RowAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Red text for destructive actions. */
  danger?: boolean;
}

export interface DataTableProps<T extends MRT_RowData> {
  columns: MRT_ColumnDef<T>[];
  /** Server action that returns one page for the given table state. */
  fetchPage: (query: ListQuery) => Promise<ActionResult<ListResult<T>>>;
  getRowId: (row: T) => string;
  /** Change this number to make the table re-fetch (e.g. after a save). */
  reloadKey?: number;
  /** Facets shown in the Filter panel; values are sent to the server as column filters. */
  filters?: FilterDef[];
  exportColumns?: ExportColumn<T>[];
  exportFileName?: string;
  /** Items for the row's ⋮ menu. */
  rowActions?: (row: T) => RowAction[];
  searchPlaceholder?: string;
  initialPageSize?: number;
  /** Columns hidden until the user turns them on (column button). */
  hiddenColumns?: string[];
  /** Opens a row (e.g. its detail page) when the row is clicked. */
  onRowClick?: (row: T) => void;
  /** The row as shown on phones, where there are no columns. */
  mobileRow: (row: T) => MobileRow;
}

const SEARCH_DEBOUNCE_MS = 300;

/**
 * The one list component for the whole app: Material React Table in server-side mode,
 * with search, a Filter panel, sorting, column hiding, density, row menus,
 * pagination and Excel export of everything matching the current filters.
 */
export function DataTable<T extends MRT_RowData>({
  columns,
  fetchPage,
  getRowId,
  reloadKey = 0,
  filters = [],
  exportColumns,
  exportFileName = 'export',
  rowActions,
  searchPlaceholder = t.common.searchHere,
  initialPageSize = 10,
  hiddenColumns = [],
  onRowClick,
  mobileRow,
}: DataTableProps<T>) {
  const notify = useNotify();
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  /** Key of the query whose rows are on screen; null until the first load finishes. */
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [pagination, setPagination] = useState<MRT_PaginationState>({
    pageIndex: 0,
    pageSize: initialPageSize,
  });
  const [sorting, setSorting] = useState<MRT_SortingState>([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filterState, setFilterState] = useState<FilterState>({});
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const requestSeq = useRef(0);

  // Debounce typing in the search box.
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim());
      setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [searchInput]);

  const buildQuery = useCallback(
    (overrides?: Partial<ListQuery>): ListQuery => ({
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      sorting: sorting.map((s) => ({ id: s.id, desc: s.desc })),
      globalFilter: search,
      columnFilters: Object.entries(filterState)
        .filter(([, values]) => values.length > 0)
        .map(([id, values]) => ({ id, value: values })),
      ...overrides,
    }),
    [pagination, sorting, search, filterState],
  );

  const query = useMemo(() => buildQuery(), [buildQuery]);
  const queryKey = `${reloadKey}:${JSON.stringify(query)}`;
  const loading = loadedKey === null;
  const refetching = !loading && loadedKey !== queryKey;

  useEffect(() => {
    const seq = ++requestSeq.current;
    fetchPage(query)
      .then((res) => {
        if (seq !== requestSeq.current) return; // a newer request is in flight
        if (res.ok) {
          setRows(res.data.rows);
          setTotal(res.data.total);
          setLoadError(null);
        } else {
          setLoadError(res.error);
        }
      })
      .catch(() => {
        if (seq === requestSeq.current) setLoadError(t.common.loadFailed);
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoadedKey(queryKey);
      });
  }, [fetchPage, query, queryKey]);

  const handleExport = async () => {
    if (!exportColumns) return;
    setExporting(true);
    try {
      const res = await fetchPage(buildQuery({ pageIndex: 0, pageSize: 5000 }));
      if (!res.ok) throw new Error(res.error);
      await exportToExcel(exportFileName, exportFileName, exportColumns, res.data.rows);
    } catch (err) {
      notify.error(err instanceof Error && err.message ? err.message : t.common.genericError);
    } finally {
      setExporting(false);
    }
  };

  const applyFilters = (next: FilterState) => {
    setFilterState(next);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };

  const removeFilter = (id: string, value: string) =>
    applyFilters({ ...filterState, [id]: (filterState[id] ?? []).filter((v) => v !== value) });

  const activeChips = useMemo(
    () =>
      filters.flatMap((f) =>
        (filterState[f.id] ?? []).map((value) => ({
          filterId: f.id,
          value,
          label:
            f.kind === 'dateRange'
              ? rangeChipLabel(f.label, value)
              : (f.options?.find((o) => o.value === value)?.label ?? value),
        })),
      ),
    [filters, filterState],
  );
  const filtered = !!search || activeChips.length > 0;
  const pageCount = Math.max(1, Math.ceil(total / pagination.pageSize));
  const from = total === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const to = Math.min(total, (pagination.pageIndex + 1) * pagination.pageSize);

  const table = useMaterialReactTable<T>({
    columns,
    data: rows,
    getRowId,
    rowCount: total,
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    enableColumnFilters: false,
    enableGlobalFilter: false,
    enableHiding: true,
    enableDensityToggle: true,
    enableFullScreenToggle: false,
    enableColumnActions: false,
    enableRowActions: !!rowActions,
    positionActionsColumn: 'last',
    renderRowActionMenuItems: rowActions
      ? ({ row, closeMenu }) =>
          rowActions(row.original).map((a) => (
            <MenuItem
              key={a.label}
              onClick={() => {
                closeMenu();
                a.onClick();
              }}
              sx={a.danger ? { color: 'error.main' } : undefined}
            >
              <ListItemIcon sx={{ color: 'inherit', '& svg': { fontSize: 18 } }}>
                {a.icon}
              </ListItemIcon>
              {a.label}
            </MenuItem>
          ))
      : undefined,
    onPaginationChange: setPagination,
    onSortingChange: (updater) => {
      setSorting(updater);
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    state: {
      pagination,
      sorting,
      isLoading: loading,
      showProgressBars: refetching,
      showAlertBanner: !!loadError,
    },
    initialState: {
      density: 'comfortable',
      columnVisibility: Object.fromEntries(hiddenColumns.map((id) => [id, false])),
    },
    muiToolbarAlertBannerProps: loadError ? { color: 'error', children: loadError } : undefined,
    muiTablePaperProps: {
      variant: 'outlined',
      sx: { borderRadius: 4, overflow: 'hidden', borderColor: 'divider' },
    },
    muiTableContainerProps: { sx: { maxWidth: '100%' } },
    // Let columns size to their content instead of fixed 180px widths.
    defaultColumn: { size: 80, minSize: 40 },
    muiTableProps: { sx: { tableLayout: 'auto' } },
    muiTableHeadCellProps: {
      sx: (theme) => ({
        bgcolor: 'tableHead',
        color: theme.palette.text.primary,
        fontWeight: 500,
        fontSize: '0.8125rem',
        borderBottom: `1px solid ${theme.palette.divider}`,
        py: 1.25,
        '& .Mui-TableHeadCell-Content-Wrapper': { whiteSpace: 'nowrap' },
      }),
    },
    muiTableBodyCellProps: {
      sx: (theme) => ({ fontSize: '0.875rem', borderBottom: `1px solid ${theme.palette.divider}` }),
    },
    muiTableBodyRowProps: ({ row }) => ({
      hover: true,
      onClick: onRowClick
        ? (e) => {
            // Ignore clicks on buttons/menus inside the row.
            if ((e.target as HTMLElement).closest('button, a, [role="menuitem"], input')) return;
            onRowClick(row.original);
          }
        : undefined,
      sx: { cursor: onRowClick ? 'pointer' : undefined, '&:last-of-type td': { borderBottom: 0 } },
    }),
    displayColumnDefOptions: {
      'mrt-row-actions': { header: '', size: 56, muiTableBodyCellProps: { align: 'right' } },
    },
    icons: { MoreHorizIcon: MoreVertIconSmall },
    renderEmptyRowsFallback: () => (
      <EmptyState title={filtered ? t.common.noRecordsFiltered : t.common.noRecords} />
    ),
    renderTopToolbar: ({ table: tbl }) => (
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, flexWrap: 'wrap' }}>
          <Box
            sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: '1 1 220px', minWidth: 180 }}
          >
            <SearchRounded sx={{ color: 'text.secondary', fontSize: 20 }} />
            <InputBase
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={searchPlaceholder}
              inputProps={{ 'aria-label': searchPlaceholder }}
              sx={{ flex: 1, fontSize: '0.875rem' }}
            />
            {refetching ? <CircularProgress size={16} /> : null}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {filters.length > 0 ? (
              <Button
                size="small"
                color="inherit"
                startIcon={<FilterListRounded />}
                onClick={(e) => setFilterAnchor(e.currentTarget)}
                aria-haspopup="dialog"
              >
                {t.common.filter}
                {activeChips.length ? ` (${activeChips.length})` : ''}
              </Button>
            ) : null}
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.75 }} />
            <MRT_ShowHideColumnsButton table={tbl} size="small" />
            <MRT_ToggleDensePaddingButton table={tbl} size="small" />
            {exportColumns ? (
              <Tooltip title={t.common.exportExcel}>
                <span>
                  <IconButton
                    size="small"
                    onClick={handleExport}
                    disabled={loading || exporting || total === 0}
                    aria-label={t.common.exportExcel}
                  >
                    {exporting ? (
                      <CircularProgress size={18} />
                    ) : (
                      <FileDownloadOutlined fontSize="small" />
                    )}
                  </IconButton>
                </span>
              </Tooltip>
            ) : null}
          </Box>
        </Box>
        {activeChips.length > 0 ? (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.75,
              px: 2,
              pb: 1.25,
              flexWrap: 'wrap',
            }}
          >
            {activeChips.map((c) => (
              <Chip
                key={`${c.filterId}:${c.value}`}
                size="small"
                variant="outlined"
                label={c.label}
                onDelete={() => removeFilter(c.filterId, c.value)}
                sx={{ borderColor: 'divider' }}
              />
            ))}
            <Button
              size="small"
              color="error"
              onClick={() => applyFilters({})}
              sx={{ minHeight: 24, py: 0 }}
            >
              {t.common.clearAll}
            </Button>
          </Box>
        ) : null}
        <FilterPanel
          anchorEl={filterAnchor}
          onClose={() => setFilterAnchor(null)}
          filters={filters}
          value={filterState}
          onApply={(next) => {
            applyFilters(next);
            setFilterAnchor(null);
          }}
        />
      </Box>
    ),
    renderBottomToolbar: () => (
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' },
          alignItems: 'center',
          justifyItems: { xs: 'center', md: 'stretch' },
          gap: 1.5,
          px: 2,
          py: 1.5,
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="body2" color="text.secondary">
          {t.common.showingRange(from, to, total)}
        </Typography>
        <Pagination
          count={pageCount}
          page={pagination.pageIndex + 1}
          onChange={(_e, page) => setPagination((p) => ({ ...p, pageIndex: page - 1 }))}
          shape="rounded"
          color="primary"
          siblingCount={1}
          renderItem={(item) => (
            <PaginationItem
              {...item}
              slots={{ previous: PrevLabel, next: NextLabel }}
              sx={
                item.type === 'previous' || item.type === 'next'
                  ? { px: 1, color: 'text.secondary' }
                  : undefined
              }
            />
          )}
        />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, justifySelf: { md: 'end' } }}>
          <Typography
            variant="body2"
            color="text.secondary"
            component="label"
            htmlFor="rows-per-page"
          >
            {t.common.rowsPerPage}
          </Typography>
          <Select
            id="rows-per-page"
            size="small"
            value={pagination.pageSize}
            onChange={(e) => setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })}
            sx={{ fontSize: '0.8125rem', '& .MuiSelect-select': { py: 0.5 } }}
          >
            {[10, 25, 50, 100].map((n) => (
              <MenuItem key={n} value={n}>
                {n}
              </MenuItem>
            ))}
          </Select>
        </Box>
      </Box>
    ),
  });

  if (!isPhone) return <MaterialReactTable table={table} />;

  return (
    <>
      <MobileList<T>
        rows={rows}
        getRowId={getRowId}
        mobileRow={mobileRow}
        rowActions={rowActions}
        onRowClick={onRowClick}
        search={searchInput}
        onSearch={setSearchInput}
        searchPlaceholder={searchPlaceholder}
        chips={activeChips.map((c) => ({
          key: `${c.filterId}:${c.value}`,
          label: c.label,
          onDelete: () => removeFilter(c.filterId, c.value),
        }))}
        onClearFilters={() => applyFilters({})}
        onOpenFilters={filters.length > 0 ? setFilterAnchor : undefined}
        sortOptions={columns.flatMap((c) =>
          c.accessorKey && c.enableSorting !== false
            ? [{ id: String(c.accessorKey), label: c.header }]
            : [],
        )}
        sorting={sorting}
        onSort={(id) => {
          setSorting((s) => nextSorting(s, id));
          setPagination((p) => ({ ...p, pageIndex: 0 }));
        }}
        onExport={exportColumns ? handleExport : undefined}
        exportDisabled={loading || exporting || total === 0}
        loading={loading}
        refetching={refetching}
        error={loadError}
        filtered={filtered}
        rangeText={t.common.showingRange(from, to, total)}
        page={pagination.pageIndex}
        pageCount={pageCount}
        onPage={(pageIndex) => setPagination((p) => ({ ...p, pageIndex }))}
      />
      <FilterPanel
        sheet
        anchorEl={filterAnchor}
        onClose={() => setFilterAnchor(null)}
        filters={filters}
        value={filterState}
        onApply={(next) => {
          applyFilters(next);
          setFilterAnchor(null);
        }}
      />
    </>
  );
}

function PrevLabel() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <ArrowBack sx={{ fontSize: 16 }} />
      <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
        {t.common.previous}
      </Box>
    </Box>
  );
}

function NextLabel() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
        {t.common.next}
      </Box>
      <ArrowForward sx={{ fontSize: 16 }} />
    </Box>
  );
}

function MoreVertIconSmall() {
  return <MoreVert fontSize="small" />;
}
