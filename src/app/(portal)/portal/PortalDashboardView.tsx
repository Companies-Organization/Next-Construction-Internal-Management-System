'use client';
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
import { Kpi, kpiGridSx } from '@/components/dashboard/Kpi';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { MoneyText } from '@/components/MoneyText';
import { CardTitle, payTableSx } from '@/components/payroll/ui';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import type { PortalDashboard } from '@/lib/portal-dashboard';
import { SITE_STATUS_TONE } from '@/lib/site-ui';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';

const P = t.portal;
const S = t.portal.dash;
const siteHref = (id: string) => `/portal/sites/${id}`;

function Bar({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color: 'success' | 'primary';
}) {
  return (
    <>
      <Typography variant="body2">{value}%</Typography>
      <LinearProgress
        variant="determinate"
        value={value}
        color={color}
        aria-label={`${label} ${value}%`}
        sx={{ height: 6, borderRadius: 3, bgcolor: 'grey50' }}
      />
    </>
  );
}

const listItemSx = {
  display: 'block',
  px: 2.5,
  py: 1.5,
  color: 'inherit',
  textDecoration: 'none',
  borderBottom: 1,
  borderColor: 'divider',
  '&:last-of-type': { borderBottom: 0 },
  '&:hover': { bgcolor: 'grey50' },
} as const;

/** The client's home: the same figures-and-tables layout as the staff dashboard. */
export function PortalDashboardView({ data: d, name }: { data: PortalDashboard; name: string }) {
  const header = <PageHeader title={P.welcome(name)} subtitle={P.subtitle} />;
  if (d.projects.total === 0)
    return (
      <>
        {header}
        <Card>
          <EmptyState title={P.noSites} />
        </Card>
      </>
    );
  const single = d.rows.length === 1 ? siteHref(d.rows[0]!.id) : undefined;
  return (
    <>
      {header}
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <Card>
          <Box sx={kpiGridSx}>
            <Kpi
              label={S.projects}
              value={d.projects.total}
              hint={S.projectsHint(
                d.projects.inProgress,
                d.projects.notStarted,
                d.projects.completed,
              )}
              href={single}
            />
            <Kpi
              label={S.totalDue}
              value={formatLkr(d.totalDue)}
              hint={S.totalDueHint}
              href={single}
            />
            <Kpi
              label={S.paid}
              value={formatLkr(d.received)}
              hint={S.paidHint(d.receivedPercent)}
              href={single}
              color="success.dark"
            />
            <Kpi
              label={S.outstanding}
              value={formatLkr(d.outstanding)}
              hint={S.outstandingHint(d.waitingRequests)}
              href={single}
              color={cmpMoney(d.outstanding, '0') > 0 ? 'warning.dark' : undefined}
            />
            <Kpi
              label={S.work}
              value={d.work.percent === null ? S.none : `${d.work.percent}%`}
              hint={S.workHint(d.work.done, d.work.total, d.work.today)}
              href={single}
            />
            <Kpi
              label={S.labourers}
              value={d.labourersToday ?? S.none}
              hint={S.labourersHint(d.lastUpdate ? formatDate(d.lastUpdate) : null)}
              href={single}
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
            <CardTitle title={S.table} />
            <TableContainer>
              <Table size="small" sx={payTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>{S.project}</TableCell>
                    <TableCell sx={{ minWidth: 110 }}>{S.paidCol}</TableCell>
                    <TableCell sx={{ minWidth: 110 }}>{S.workCol}</TableCell>
                    <TableCell align="right">{S.outstandingCol}</TableCell>
                    <TableCell>{S.lastUpdate}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {d.rows.map((r) => (
                    <TableRow key={r.id} hover>
                      <TableCell>
                        <Box
                          sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}
                        >
                          <MuiLink
                            component={Link}
                            href={siteHref(r.id)}
                            underline="hover"
                            sx={{ fontWeight: 500 }}
                          >
                            {r.name}
                          </MuiLink>
                          <StatusChip
                            label={P.siteStatuses[r.status]}
                            tone={SITE_STATUS_TONE[r.status]}
                          />
                        </Box>
                        <Typography variant="body2" color="text.secondary">
                          {r.siteNo}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Bar value={r.receivedPercent} label={S.paidCol} color="success" />
                      </TableCell>
                      <TableCell>
                        {r.workPercent === null ? (
                          <Typography variant="body2" color="text.secondary">
                            {S.noPlan}
                          </Typography>
                        ) : (
                          <Bar value={r.workPercent} label={S.workCol} color="primary" />
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <MoneyText value={r.outstanding} />
                      </TableCell>
                      <TableCell>{r.lastUpdate ? formatDate(r.lastUpdate) : S.none}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>

          <Box sx={{ display: 'grid', gap: 2.5 }}>
            <Card>
              <CardTitle title={S.paymentsDue} />
              {d.paymentsDue.length === 0 ? (
                <EmptyState title={S.noPaymentsDue} />
              ) : (
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {d.paymentsDue.map((p) => (
                    <Box
                      component="li"
                      key={`${p.siteId}-${p.stage}-${p.dueDate}`}
                      sx={{
                        borderBottom: 1,
                        borderColor: 'divider',
                        '&:last-of-type': { borderBottom: 0 },
                      }}
                    >
                      <Box
                        component={Link}
                        href={siteHref(p.siteId)}
                        sx={{ ...listItemSx, borderBottom: 0 }}
                      >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {p.stage}
                          </Typography>
                          <MoneyText value={p.left} />
                        </Box>
                        <Box
                          sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}
                        >
                          <Typography variant="body2" color="text.secondary">
                            {p.siteName} · {S.dueOn(formatDate(p.dueDate))}
                          </Typography>
                          {p.overdue ? <StatusChip label={S.overdue} tone="error" /> : null}
                        </Box>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}
            </Card>
            <Card>
              <CardTitle title={S.latest} />
              {d.latest.length === 0 ? (
                <EmptyState title={S.noLatest} />
              ) : (
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {d.latest.map((l) => (
                    <Box
                      component="li"
                      key={`${l.siteId}-${l.workDate}`}
                      sx={{
                        borderBottom: 1,
                        borderColor: 'divider',
                        '&:last-of-type': { borderBottom: 0 },
                      }}
                    >
                      <Box
                        component={Link}
                        href={siteHref(l.siteId)}
                        sx={{ ...listItemSx, borderBottom: 0 }}
                      >
                        <Typography variant="body2" color="text.secondary">
                          {formatDate(l.workDate)} · {l.siteName} ·{' '}
                          {t.siteProgress.labourers(l.labourerCount)}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {l.description}
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}
            </Card>
          </Box>
        </Box>
      </Box>
    </>
  );
}
