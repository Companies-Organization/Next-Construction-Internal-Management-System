'use client';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import FilterListRounded from '@mui/icons-material/FilterListRounded';
import MoreVert from '@mui/icons-material/MoreVert';
import PhoneOutlined from '@mui/icons-material/PhoneOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import Alert from '@mui/material/Alert';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputBase from '@mui/material/InputBase';
import LinearProgress from '@mui/material/LinearProgress';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import type { SortRule } from '@/lib/list-sort';
import { t } from '@/lib/strings/en';
import type { RowAction } from './DataTable';

/** What one record shows as a row on a phone. */
export interface MobileRow {
  /** Plain name of the record, used to label its buttons. */
  name: string;
  /** Avatar or thumbnail. */
  leading?: ReactNode;
  title: ReactNode;
  /** Short detail lines under the title; empty ones are left out. */
  lines?: ReactNode[];
  /** Right-hand side, above the status (usually the amount). */
  value?: ReactNode;
  status?: ReactNode;
  /** Adds a call button. */
  phone?: string | null;
  /** Anything with its own link or button, shown under the row. */
  extra?: ReactNode;
}

export interface MobileListProps<T> {
  rows: T[];
  getRowId: (row: T) => string;
  mobileRow: (row: T) => MobileRow;
  rowActions?: (row: T) => RowAction[];
  onRowClick?: (row: T) => void;

  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder: string;

  chips: { key: string; label: string; onDelete: () => void }[];
  onClearFilters: () => void;
  onOpenFilters?: (anchor: HTMLElement) => void;

  sortOptions: { id: string; label: string }[];
  sorting: SortRule[];
  onSort: (id: string) => void;

  onExport?: () => void;
  exportDisabled: boolean;

  loading: boolean;
  refetching: boolean;
  error: string | null;
  filtered: boolean;

  rangeText: string;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}

const lineSx = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const;

/** The phone version of DataTable: compact rows instead of columns. */
export function MobileList<T>({
  rows,
  getRowId,
  mobileRow,
  rowActions,
  onRowClick,
  ...p
}: MobileListProps<T>) {
  const [toolsAnchor, setToolsAnchor] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: RowAction[] } | null>(null);
  const hasTools = p.sortOptions.length > 0 || !!p.onExport;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1.5,
            height: 44,
            borderRadius: 2.5,
            bgcolor: 'grey50',
          }}
        >
          <SearchRounded sx={{ color: 'text.secondary', fontSize: 20 }} />
          <InputBase
            value={p.search}
            onChange={(e) => p.onSearch(e.target.value)}
            placeholder={p.searchPlaceholder}
            inputProps={{ 'aria-label': p.searchPlaceholder }}
            // 16px stops iPhones zooming in when the box is tapped.
            sx={{ flex: 1, minWidth: 0, fontSize: '1rem' }}
          />
          {p.refetching ? <CircularProgress size={16} /> : null}
        </Box>
        {p.onOpenFilters ? (
          <IconButton
            onClick={(e) => p.onOpenFilters?.(e.currentTarget)}
            aria-label={t.common.filter}
            aria-haspopup="dialog"
            sx={{ border: 1, borderColor: 'divider', width: 44, height: 44 }}
          >
            <Badge badgeContent={p.chips.length} color="primary">
              <FilterListRounded fontSize="small" />
            </Badge>
          </IconButton>
        ) : null}
        {hasTools ? (
          <IconButton
            onClick={(e) => setToolsAnchor(e.currentTarget)}
            aria-label={t.common.listOptions}
            aria-haspopup="menu"
            sx={{ width: 32, height: 44 }}
          >
            <MoreVert fontSize="small" />
          </IconButton>
        ) : null}
      </Box>

      <Menu anchorEl={toolsAnchor} open={!!toolsAnchor} onClose={() => setToolsAnchor(null)}>
        {p.sortOptions.length > 0 ? <ListSubheader>{t.common.sort}</ListSubheader> : null}
        {p.sortOptions.map((o) => {
          const active = p.sorting[0]?.id === o.id;
          const Arrow = p.sorting[0]?.desc ? ArrowDownward : ArrowUpward;
          return (
            <MenuItem
              key={o.id}
              selected={active}
              onClick={() => {
                setToolsAnchor(null);
                p.onSort(o.id);
              }}
            >
              <ListItemIcon>
                <Arrow sx={{ fontSize: 16, visibility: active ? 'visible' : 'hidden' }} />
              </ListItemIcon>
              {o.label}
            </MenuItem>
          );
        })}
        {p.onExport && p.sortOptions.length > 0 ? <Divider /> : null}
        {p.onExport ? (
          <MenuItem
            disabled={p.exportDisabled}
            onClick={() => {
              setToolsAnchor(null);
              p.onExport?.();
            }}
          >
            <ListItemIcon>
              <FileDownloadOutlined sx={{ fontSize: 18 }} />
            </ListItemIcon>
            {t.common.exportExcel}
          </MenuItem>
        ) : null}
      </Menu>

      {p.chips.length > 0 ? (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1 }}>
          {p.chips.map((c) => (
            <Chip
              key={c.key}
              size="small"
              variant="outlined"
              label={c.label}
              onDelete={c.onDelete}
              sx={{ borderColor: 'divider' }}
            />
          ))}
          <Button
            size="small"
            color="error"
            onClick={p.onClearFilters}
            sx={{ minHeight: 24, py: 0 }}
          >
            {t.common.clearAll}
          </Button>
        </Box>
      ) : null}

      {p.error ? (
        <Alert severity="error" sx={{ mb: 1 }}>
          {p.error}
        </Alert>
      ) : null}
      <Box sx={{ height: 4 }}>{p.refetching ? <LinearProgress /> : null}</Box>

      {p.loading ? (
        <Box aria-busy="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Box key={i} sx={{ display: 'flex', gap: 1.5, py: 1.25 }}>
              <Skeleton variant="circular" width={36} height={36} />
              <Box sx={{ flex: 1 }}>
                <Skeleton width="55%" />
                <Skeleton width="35%" />
              </Box>
            </Box>
          ))}
        </Box>
      ) : rows.length === 0 ? (
        <EmptyState title={p.filtered ? t.common.noRecordsFiltered : t.common.noRecords} />
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {rows.map((row) => {
            const m = mobileRow(row);
            const actions = rowActions?.(row) ?? [];
            const main = (
              <>
                {m.leading}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography component="span" sx={{ ...lineSx, fontWeight: 500 }}>
                    {m.title}
                  </Typography>
                  {(m.lines ?? []).filter(Boolean).map((line, i) => (
                    <Typography
                      key={i}
                      component="span"
                      variant="body2"
                      color="text.secondary"
                      sx={lineSx}
                    >
                      {line}
                    </Typography>
                  ))}
                </Box>
                {m.value || m.status ? (
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: 0.5,
                      flexShrink: 0,
                      maxWidth: '45%',
                      textAlign: 'right',
                    }}
                  >
                    {m.value}
                    {m.status}
                  </Box>
                ) : null}
              </>
            );
            const mainSx = {
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 1.25,
              py: 1.25,
              textAlign: 'left',
            } as const;
            return (
              <Box
                component="li"
                key={getRowId(row)}
                sx={{ borderBottom: 1, borderColor: 'divider' }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                  {onRowClick ? (
                    <ButtonBase onClick={() => onRowClick(row)} sx={mainSx}>
                      {main}
                    </ButtonBase>
                  ) : (
                    <Box sx={mainSx}>{main}</Box>
                  )}
                  {m.phone ? (
                    <IconButton
                      href={`tel:${m.phone}`}
                      aria-label={t.common.call(m.name)}
                      sx={{ color: 'primary.main', width: 36, height: 44 }}
                    >
                      <PhoneOutlined fontSize="small" />
                    </IconButton>
                  ) : null}
                  {actions.length > 0 ? (
                    <IconButton
                      onClick={(e) => setMenu({ anchor: e.currentTarget, items: actions })}
                      aria-label={t.common.actionsFor(m.name)}
                      aria-haspopup="menu"
                      sx={{ width: 32, height: 44 }}
                    >
                      <MoreVert fontSize="small" />
                    </IconButton>
                  ) : null}
                </Box>
                {m.extra ? <Box sx={{ pb: 1 }}>{m.extra}</Box> : null}
              </Box>
            );
          })}
        </Box>
      )}

      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {menu?.items.map((a) => (
          <MenuItem
            key={a.label}
            onClick={() => {
              setMenu(null);
              a.onClick();
            }}
            sx={a.danger ? { color: 'error.main' } : undefined}
          >
            <ListItemIcon sx={{ color: 'inherit', '& svg': { fontSize: 18 } }}>
              {a.icon}
            </ListItemIcon>
            {a.label}
          </MenuItem>
        ))}
      </Menu>

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pt: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          {p.rangeText}
        </Typography>
        {p.pageCount > 1 ? (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <IconButton
              onClick={() => p.onPage(p.page - 1)}
              disabled={p.page === 0}
              aria-label={t.common.previous}
              sx={{ border: 1, borderColor: 'divider', width: 44, height: 40 }}
            >
              <ArrowBack fontSize="small" />
            </IconButton>
            <IconButton
              onClick={() => p.onPage(p.page + 1)}
              disabled={p.page >= p.pageCount - 1}
              aria-label={t.common.next}
              sx={{ border: 1, borderColor: 'divider', width: 44, height: 40 }}
            >
              <ArrowForward fontSize="small" />
            </IconButton>
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
