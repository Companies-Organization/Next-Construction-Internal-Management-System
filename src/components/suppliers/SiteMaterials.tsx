'use client';
import Add from '@mui/icons-material/Add';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MoneyText } from '@/components/MoneyText';
import { CardTitle, payTableSx, Stat, StatStrip } from '@/components/payroll/ui';
import { formatLkr } from '@/lib/money';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { getSiteMaterialsAction } from '@/app/(app)/suppliers/actions';
import type { SiteMaterials as SiteMaterialsData } from '@/server/services/supplier.service';
import { DeliveriesTable } from './DeliveriesTable';
import { DeliveryDialog } from './DeliveryDialog';

const M = t.siteMaterials;

/** A site's material cost: totals, per material, per supplier, and its delivery bills. */
export function SiteMaterials({ siteId, canRecord }: { siteId: string; canRecord: boolean }) {
  const [data, setData] = useState<SiteMaterialsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    getSiteMaterialsAction({ siteId }).then((res) => {
      if (!live) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, [siteId, reload]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Skeleton variant="rounded" height={200} />;
  const hasAny = data.byMaterial.length > 0;
  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      {!data.includesMaterials ? <Alert severity="info">{M.labourOnly}</Alert> : null}
      <Card>
        <CardTitle
          title={M.title}
          actions={
            data.includesMaterials && canRecord ? (
              <Button variant="outlined" startIcon={<Add />} onClick={() => setOpen(true)}>
                {t.deliveries.add}
              </Button>
            ) : null
          }
        />
        <StatStrip columns={4}>
          <Stat label={M.materials} value={formatLkr(data.totals.materials)} />
          <Stat label={M.transport} value={formatLkr(data.totals.transport)} />
          <Stat label={M.total} value={formatLkr(data.totals.total)} />
          <Stat
            label={M.owed}
            value={formatLkr(data.totals.owed)}
            color={cmpMoney(data.totals.owed, '0') > 0 ? 'warning.dark' : undefined}
          />
        </StatStrip>
        {!hasAny ? (
          <EmptyState title={M.empty} />
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
              gap: '1px',
              bgcolor: 'divider',
            }}
          >
            <Box sx={{ bgcolor: 'background.paper' }}>
              <TableContainer>
                <Table size="small" sx={payTableSx}>
                  <TableHead>
                    <TableRow>
                      <TableCell>{M.byMaterial}</TableCell>
                      <TableCell align="right">{M.quantity}</TableCell>
                      <TableCell align="right">{t.deliveries.f.amount}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.byMaterial.map((m) => (
                      <TableRow key={`${m.materialId}-${m.unit}`} hover>
                        <TableCell sx={{ fontWeight: 500 }}>{m.name}</TableCell>
                        <TableCell align="right">
                          {m.quantity} {t.units[m.unit] ?? m.unit}
                        </TableCell>
                        <TableCell align="right">
                          <MoneyText value={m.amount} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
            <Box sx={{ bgcolor: 'background.paper' }}>
              <TableContainer>
                <Table size="small" sx={payTableSx}>
                  <TableHead>
                    <TableRow>
                      <TableCell>{M.bySupplier}</TableCell>
                      <TableCell align="right">{t.deliveries.f.total}</TableCell>
                      <TableCell align="right">{M.owed}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.bySupplier.map((s) => (
                      <TableRow key={s.supplierId} hover>
                        <TableCell>
                          <MuiLink
                            component={Link}
                            href={`/suppliers/${s.supplierId}`}
                            underline="hover"
                          >
                            {s.name}
                          </MuiLink>
                        </TableCell>
                        <TableCell align="right">
                          <MoneyText value={s.total} />
                        </TableCell>
                        <TableCell align="right">
                          <MoneyText
                            value={s.owed}
                            color={cmpMoney(s.owed, '0') > 0 ? 'warning.dark' : 'text.secondary'}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          </Box>
        )}
      </Card>
      {hasAny || data.includesMaterials ? (
        <DeliveriesTable fixed={{ id: 'siteId', value: siteId }} reloadKey={reload} />
      ) : null}
      {open ? (
        <DeliveryDialog
          siteId={siteId}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setReload((k) => k + 1);
          }}
        />
      ) : null}
    </Box>
  );
}
