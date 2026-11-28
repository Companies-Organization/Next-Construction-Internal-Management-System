'use client';
import Add from '@mui/icons-material/Add';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { LinkButton } from '@/components/LinkButton';
import { MoneyText } from '@/components/MoneyText';
import { SITE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { ClientSiteSummary } from '@/server/services/site.service';

const C = t.clients;
const S = t.sites;

/** The client's sites with what is due, received and outstanding on each, plus totals. */
export function ClientSites({
  clientId,
  summary,
}: {
  clientId: string;
  summary: ClientSiteSummary;
}) {
  return (
    <Card sx={{ gridColumn: '1 / -1' }}>
      <Box
        sx={{
          px: 2.5,
          py: 1.75,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" component="h2" sx={{ flex: 1 }}>
          {C.sitesTitle} ({summary.sites.length})
        </Typography>
        <LinkButton href={`/sites/new?clientId=${clientId}`} variant="outlined" startIcon={<Add />}>
          {C.addSite}
        </LinkButton>
      </Box>
      {summary.sites.length ? (
        <TableContainer>
          <Table
            size="small"
            sx={{
              '& th': { bgcolor: 'tableHead', fontWeight: 500, whiteSpace: 'nowrap' },
              '& td, & th': { py: 1.25 },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell>{S.fields.site}</TableCell>
                <TableCell>{S.fields.status}</TableCell>
                <TableCell align="right">{S.money.totalDue}</TableCell>
                <TableCell align="right">{S.money.received}</TableCell>
                <TableCell align="right">{S.money.outstanding}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {summary.sites.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell>
                    <MuiLink
                      component={Link}
                      href={`/sites/${s.id}`}
                      underline="hover"
                      sx={{ fontWeight: 500 }}
                    >
                      {s.name}
                    </MuiLink>
                    <Typography variant="body2" color="text.secondary">
                      {s.siteNo} · {s.city}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <StatusChip label={S.statuses[s.status]} tone={SITE_STATUS_TONE[s.status]} />
                  </TableCell>
                  <TableCell align="right">
                    <MoneyText value={s.contractValue} />
                  </TableCell>
                  <TableCell align="right">
                    <MoneyText value={s.received} />
                  </TableCell>
                  <TableCell align="right">
                    <MoneyText
                      value={s.outstanding}
                      color={Number(s.outstanding) > 0 ? 'warning.dark' : undefined}
                    />
                  </TableCell>
                </TableRow>
              ))}
              <TableRow sx={{ '& td': { fontWeight: 600, borderBottom: 0 } }}>
                <TableCell colSpan={2}>{S.plan.total}</TableCell>
                <TableCell align="right">
                  <MoneyText value={summary.totals.totalDue} />
                </TableCell>
                <TableCell align="right">
                  <MoneyText value={summary.totals.received} />
                </TableCell>
                <TableCell align="right">
                  <MoneyText value={summary.totals.outstanding} />
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <EmptyState title={C.sitesEmpty} />
      )}
    </Card>
  );
}
