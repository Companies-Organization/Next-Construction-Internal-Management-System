'use client';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import LinearProgress from '@mui/material/LinearProgress';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { CardTitle, payTableSx } from '@/components/payroll/ui';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { SITE_STATUS_TONE } from '@/lib/site-ui';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { Dashboard } from '@/server/services/dashboard.service';

const D = t.dashboard;

function Kpi({
  label,
  value,
  hint,
  href,
  color,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  href: string;
  color?: string;
}) {
  return (
    <Box
      component={Link}
      href={href}
      sx={{
        p: 2.5,
        bgcolor: 'background.paper',
        color: 'inherit',
        textDecoration: 'none',
        '&:hover': { bgcolor: 'grey50' },
        '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: -2 },
      }}
    >
      <Typography variant="subtitle1" component="h2">
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.75rem', fontWeight: 500, mt: 1.5, lineHeight: 1.2, color }}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {hint}
      </Typography>
    </Box>
  );
}

const BAR: Record<'OK' | 'NEAR' | 'OVER', 'success' | 'warning' | 'error'> = {
  OK: 'success',
  NEAR: 'warning',
  OVER: 'error',
};

export function DashboardView({ data: d }: { data: Dashboard }) {
  const K = D.kpis;
  const attention: { key: string; severe: boolean; text: string; href: string }[] = [
    ...d.running
      .filter((s) => s.costs.budgetLevel === 'OVER')
      .map((s) => ({
        key: `over-${s.id}`,
        severe: true,
        text: D.attention.overBudget(s.siteNo, s.costs.budgetUsedPercent ?? 0),
        href: `/sites/${s.id}`,
      })),
    ...d.overdueStages.map((o) => ({
      key: `stage-${o.siteId}-${o.stage}`,
      severe: true,
      text: D.attention.overdue(o.siteNo, o.stage, formatDate(o.dueDate), formatLkr(o.left)),
      href: `/sites/${o.siteId}`,
    })),
    ...(d.wagesLate
      ? [{ key: 'wages', severe: true, text: D.attention.wagesLate(d.wagesLate), href: '/payroll' }]
      : []),
    ...d.running
      .filter((s) => s.costs.budgetLevel === 'NEAR')
      .map((s) => ({
        key: `near-${s.id}`,
        severe: false,
        text: D.attention.nearBudget(s.siteNo, s.costs.budgetUsedPercent ?? 0),
        href: `/sites/${s.id}`,
      })),
    ...d.running
      .filter((s) => s.status === 'IN_PROGRESS' && s.assigned > 0 && s.marked === 0)
      .map((s) => ({
        key: `att-${s.id}`,
        severe: false,
        text: D.attention.noAttendance(s.siteNo),
        href: '/attendance',
      })),
  ];

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
            gap: '1px',
            bgcolor: 'divider',
          }}
        >
          <Kpi
            label={K.sites}
            value={d.sites.inProgress}
            hint={K.sitesHint(d.sites.notStarted, d.sites.onHold)}
            href="/sites"
          />
          <Kpi
            label={K.workers}
            value={d.workers.present}
            hint={K.workersHint(d.workers.assigned, d.workers.marked)}
            href="/attendance"
          />
          <Kpi
            label={K.budget}
            value={d.budget.near + d.budget.over}
            hint={K.budgetHint(d.budget.near, d.budget.over)}
            href="/sites"
            color={d.budget.over ? 'error.main' : d.budget.near ? 'warning.dark' : undefined}
          />
          <Kpi
            label={K.clientOwed}
            value={formatLkr(d.clientOutstanding)}
            hint={K.clientOwedHint(d.overdueStages.length)}
            href="/sites"
          />
          <Kpi
            label={K.suppliersOwed}
            value={formatLkr(d.owedToSuppliers)}
            hint={K.suppliersOwedHint(d.suppliersOwed)}
            href="/suppliers"
            color={cmpMoney(d.owedToSuppliers, '0') > 0 ? 'warning.dark' : undefined}
          />
          <Kpi
            label={K.wagesOwed}
            value={formatLkr(d.wagesOwed)}
            hint={K.wagesOwedHint(d.employeesOwed, d.wagesLate)}
            href="/payroll"
            color={d.wagesLate ? 'error.main' : undefined}
          />
        </Box>
      </Card>

      <Box
        sx={{
          display: 'grid',
          gap: 2.5,
          gridTemplateColumns: { xs: '1fr', xl: '2fr 1fr' },
          alignItems: 'start',
        }}
      >
        <Card>
          <CardTitle title={D.running.title} />
          {d.running.length === 0 ? (
            <EmptyState title={D.running.empty} />
          ) : (
            <TableContainer>
              <Table size="small" sx={payTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>{D.running.site}</TableCell>
                    <TableCell align="right">{D.running.today}</TableCell>
                    <TableCell sx={{ minWidth: 120 }}>{D.running.received}</TableCell>
                    <TableCell sx={{ minWidth: 120 }}>{D.running.budget}</TableCell>
                    <TableCell align="right">{D.running.profit}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {d.running.map((s) => (
                    <TableRow key={s.id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <MuiLink
                            component={Link}
                            href={`/sites/${s.id}`}
                            underline="hover"
                            sx={{ fontWeight: 500 }}
                          >
                            {s.name}
                          </MuiLink>
                          <StatusChip
                            label={t.sites.statuses[s.status]}
                            tone={SITE_STATUS_TONE[s.status]}
                          />
                        </Box>
                        <Typography variant="body2" color="text.secondary">
                          {s.siteNo} · {s.clientName}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        {D.running.todayValue(s.presentToday, s.assigned)}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{s.receivedPercent}%</Typography>
                        <LinearProgress
                          variant="determinate"
                          value={s.receivedPercent}
                          color="success"
                          aria-label={`${D.running.received} ${s.receivedPercent}%`}
                          sx={{ height: 6, borderRadius: 3, bgcolor: 'grey50' }}
                        />
                      </TableCell>
                      <TableCell>
                        {s.costs.budgetLevel ? (
                          <>
                            <Typography variant="body2">{s.costs.budgetUsedPercent}%</Typography>
                            <LinearProgress
                              variant="determinate"
                              value={Math.min(100, s.costs.budgetUsedPercent ?? 0)}
                              color={BAR[s.costs.budgetLevel]}
                              aria-label={`${D.running.budget} ${s.costs.budgetUsedPercent}%`}
                              sx={{ height: 6, borderRadius: 3, bgcolor: 'grey50' }}
                            />
                          </>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            {t.siteCosts.noBudgetShort}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <MoneyText
                          value={s.costs.profit}
                          color={cmpMoney(s.costs.profit, '0') < 0 ? 'error.main' : 'success.dark'}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>

        <Card>
          <CardTitle title={D.attention.title} />
          {attention.length === 0 ? (
            <EmptyState title={D.attention.empty} />
          ) : (
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {attention.map((a) => (
                <Box
                  component="li"
                  key={a.key}
                  sx={{
                    borderBottom: 1,
                    borderColor: 'divider',
                    '&:last-of-type': { borderBottom: 0 },
                  }}
                >
                  <Box
                    component={Link}
                    href={a.href}
                    sx={{
                      display: 'flex',
                      gap: 1.25,
                      alignItems: 'flex-start',
                      px: 2.5,
                      py: 1.5,
                      color: 'inherit',
                      textDecoration: 'none',
                      '&:hover': { bgcolor: 'grey50' },
                    }}
                  >
                    {a.severe ? (
                      <ErrorOutline fontSize="small" sx={{ color: 'error.main', mt: 0.25 }} />
                    ) : (
                      <WarningAmberOutlined
                        fontSize="small"
                        sx={{ color: 'warning.dark', mt: 0.25 }}
                      />
                    )}
                    <Typography variant="body2">{a.text}</Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Card>
      </Box>
    </Box>
  );
}
