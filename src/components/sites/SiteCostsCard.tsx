'use client';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import LinearProgress from '@mui/material/LinearProgress';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { StatusChip, type StatusTone } from '@/components/feedback/StatusChip';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { MoneyText } from '@/components/MoneyText';
import { CardTitle } from '@/components/payroll/ui';
import { formatLkr } from '@/lib/money';
import type { BudgetLevel, SiteCostSummary } from '@/lib/site-costs';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { getSiteReportAction } from '@/app/(app)/sites/actions';
import type { ExpenseTypeTotal } from '@/server/services/site-expense.service';
import { downloadSiteReport } from './site-report';

const C = t.siteCosts;
export const BUDGET_TONE: Record<BudgetLevel, StatusTone> = {
  OK: 'success',
  NEAR: 'warning',
  OVER: 'error',
};
const BAR_COLOR: Record<BudgetLevel, 'success' | 'warning' | 'error'> = {
  OK: 'success',
  NEAR: 'warning',
  OVER: 'error',
};

function Line({
  label,
  value,
  hint,
  strong,
  indent,
}: {
  label: string;
  value: string;
  hint?: string;
  strong?: boolean;
  indent?: boolean;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 2,
        py: 1,
        borderTop: strong ? 1 : 0,
        borderColor: 'divider',
      }}
    >
      <Typography
        sx={{
          fontWeight: strong ? 600 : 400,
          pl: indent ? 2.5 : 0,
          color: indent ? 'text.secondary' : undefined,
        }}
      >
        {label}
        {hint ? (
          <Typography component="span" variant="body2" color="text.secondary">
            {' '}
            ({hint})
          </Typography>
        ) : null}
      </Typography>
      <Typography
        sx={{ fontWeight: strong ? 600 : 400, color: indent ? 'text.secondary' : undefined }}
      >
        <MoneyText value={value} />
      </Typography>
    </Box>
  );
}

/** Site overview: what the site has cost, against its budget and what the client pays. */
export function SiteCostsCard({
  site,
  costs: c,
  expenseTotals = [],
}: {
  site: { id: string; siteNo: string; name: string; clientName: string };
  costs: SiteCostSummary;
  /** What the expenses were for; shown under the Expenses line. */
  expenseTotals?: ExpenseTypeTotal[];
}) {
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const loss = cmpMoney(c.profit, '0') < 0;

  const exportReport = async () => {
    setBusy(true);
    const res = await getSiteReportAction({ id: site.id });
    if (!res.ok) {
      setBusy(false);
      return notify.error(res.error);
    }
    await downloadSiteReport(site, res.data);
    setBusy(false);
  };

  return (
    <Card>
      <CardTitle
        title={C.title}
        actions={
          <Tooltip title={C.reportHelp}>
            <Button
              variant="outlined"
              startIcon={<FileDownloadOutlined />}
              onClick={() => void exportReport()}
              loading={busy}
            >
              {C.report}
            </Button>
          </Tooltip>
        }
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1.2fr 1fr' },
          gap: '1px',
          bgcolor: 'divider',
        }}
      >
        <Box sx={{ bgcolor: 'background.paper', px: 2.5, py: 1.5 }}>
          <Line label={C.labourInRuns} value={c.labourInRuns} />
          <Line label={C.labourEstimated} value={c.labourEstimated} hint={C.estimated} />
          <Line label={C.materials} value={c.materials} />
          <Line label={C.transport} value={c.transport} />
          <Line label={C.repairs} value={c.repairs} />
          <Line label={C.machineHire} value={c.machineHire} />
          <Line label={C.machinePurchase} value={c.machinePurchase} />
          <Line label={C.expenses} value={c.expenses} />
          {expenseTotals.map((e) => (
            <Line key={e.typeId} label={e.typeName} value={e.total} indent />
          ))}
          <Line label={C.total} value={c.total} strong />
        </Box>
        <Box sx={{ bgcolor: 'background.paper', display: 'grid', gap: '1px' }}>
          <Box sx={{ px: 2.5, py: 2, bgcolor: 'background.paper' }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {C.budget}
              </Typography>
              {c.budgetLevel ? (
                <StatusChip label={C.levels[c.budgetLevel]} tone={BUDGET_TONE[c.budgetLevel]} />
              ) : null}
            </Box>
            {c.budget && c.budgetLevel ? (
              <>
                <Typography sx={{ fontSize: '1.25rem', fontWeight: 500, mt: 0.5 }}>
                  {C.budgetUsed(c.budgetUsedPercent ?? 0)}
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, c.budgetUsedPercent ?? 0)}
                  color={BAR_COLOR[c.budgetLevel]}
                  aria-label={C.budgetUsed(c.budgetUsedPercent ?? 0)}
                  sx={{ height: 8, borderRadius: 4, my: 1, bgcolor: 'grey50' }}
                />
                <Typography variant="body2" color="text.secondary">
                  {C.budgetOf(formatLkr(c.total), formatLkr(c.budget))}
                </Typography>
              </>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {C.noBudget}
              </Typography>
            )}
          </Box>
          <Box
            sx={{
              px: 2.5,
              py: 2,
              bgcolor: 'background.paper',
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            <Typography variant="body2" color="text.secondary">
              {loss ? C.loss : C.profit}
            </Typography>
            <Typography
              sx={{ fontSize: '1.25rem', fontWeight: 500, mt: 0.5 }}
              color={loss ? 'error.main' : 'success.dark'}
            >
              {formatLkr(c.profit)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {C.profitHelp}
            </Typography>
          </Box>
          <Box
            sx={{
              px: 2.5,
              py: 2,
              bgcolor: 'background.paper',
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            <Typography variant="body2" color="text.secondary">
              {C.cash}
            </Typography>
            <Typography
              sx={{ fontSize: '1.25rem', fontWeight: 500, mt: 0.5 }}
              color={cmpMoney(c.cash, '0') < 0 ? 'error.main' : undefined}
            >
              {formatLkr(c.cash)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {C.cashHelp(formatLkr(c.received), formatLkr(c.paidOut))}
            </Typography>
          </Box>
        </Box>
      </Box>
    </Card>
  );
}
