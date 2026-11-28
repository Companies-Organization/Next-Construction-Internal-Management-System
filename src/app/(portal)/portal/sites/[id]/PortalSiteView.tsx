'use client';
import ArrowBack from '@mui/icons-material/ArrowBack';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { StatusChip, type StatusTone } from '@/components/feedback/StatusChip';
import { LinkButton } from '@/components/LinkButton';
import { MoneyText } from '@/components/MoneyText';
import { fileUrl } from '@/lib/files';
import { formatDate, formatDateTime } from '@/lib/format';
import type { PaymentRequestStatus } from '@/lib/payment-requests';
import { cmpMoney } from '@/lib/site-money';
import { SITE_STATUS_TONE, STAGE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { PortalSite } from '@/server/services/portal.service';
import { PlanDayPanel } from '@/components/site-work/PlanDayPanel';
import { PlanWeeks } from '@/components/site-work/PlanWeeks';
import { ProgressFeed } from '@/components/site-work/ProgressFeed';
import { PayRequestDialog } from './PayRequestDialog';

const P = t.portal;
const REQUEST_TONE: Record<PaymentRequestStatus, StatusTone> = {
  SUBMITTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

const headSx = {
  '& th': { bgcolor: 'tableHead', fontWeight: 500, whiteSpace: 'nowrap' },
  '& td, & th': { py: 1.25 },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card component="section">
      <Box sx={{ px: 2.5, py: 1.75, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" component="h2">
          {title}
        </Typography>
      </Box>
      {children}
    </Card>
  );
}

export function PortalSiteView({ site }: { site: PortalSite }) {
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const { totals } = site;
  const owing = cmpMoney(totals.outstanding, '0') > 0;
  // Weeks that ended before today are folded away, unless that would hide the whole plan.
  const today = site.plan.panel.dates.today;
  const upcoming = site.plan.weeks.filter((w) => w.to >= today);
  const earlier = upcoming.length === 0 ? [] : site.plan.weeks.filter((w) => w.to < today);

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box>
        <LinkButton href="/portal" size="small" startIcon={<ArrowBack />}>
          {P.back}
        </LinkButton>
      </Box>

      <Card sx={{ p: 2.5 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h4" component="h1">
            {site.name}
          </Typography>
          <StatusChip label={P.siteStatuses[site.status]} tone={SITE_STATUS_TONE[site.status]} />
        </Box>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {site.siteNo} · {site.addressLine}, {site.city}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {site.startDate ? `${P.startDate}: ${formatDate(site.startDate)}` : ''}
          {site.startDate && site.expectedEndDate ? ' · ' : ''}
          {site.expectedEndDate ? `${P.expectedEnd}: ${formatDate(site.expectedEndDate)}` : ''}
        </Typography>
        {site.description ? (
          <Typography sx={{ mt: 1.5, whiteSpace: 'pre-wrap' }}>{site.description}</Typography>
        ) : null}
      </Card>

      <Card sx={{ p: 2.5 }}>
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
          }}
        >
          <Stat label={P.contract} value={totals.contractValue} />
          {cmpMoney(totals.variations, '0') > 0 ? (
            <Stat label={P.extraWork} value={totals.variations} />
          ) : null}
          <Stat label={P.paid} value={totals.received} />
          <Stat label={P.outstanding} value={totals.outstanding} strong />
        </Box>
        <LinearProgress
          variant="determinate"
          value={totals.receivedPercent}
          aria-label={P.paidPercent(totals.receivedPercent)}
          sx={{ mt: 2, height: 10, borderRadius: 5 }}
        />
        <Box
          sx={{
            mt: 1,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <Typography variant="body2" color="text.secondary">
            {P.paidPercent(totals.receivedPercent)}
          </Typography>
          {owing ? (
            <Button
              variant="contained"
              startIcon={<PaymentsOutlined />}
              onClick={() => setPaying(true)}
            >
              {P.pay}
            </Button>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {P.nothingToPay}
            </Typography>
          )}
        </Box>
      </Card>

      <Box component="section" aria-labelledby="portal-plan" sx={{ display: 'grid', gap: 1.5 }}>
        <Typography id="portal-plan" variant="h5" component="h2">
          {P.planTitle}
        </Typography>
        {site.plan.weeks.length === 0 ? (
          <Card>
            <Typography color="text.secondary" sx={{ p: 2.5 }}>
              {P.noPlan}
            </Typography>
          </Card>
        ) : (
          <>
            <PlanDayPanel panel={site.plan.panel} />
            {earlier.length ? (
              <Box>
                <Button size="small" onClick={() => setShowPast((v) => !v)}>
                  {showPast ? P.hideEarlierWeeks : P.showEarlierWeeks}
                </Button>
              </Box>
            ) : null}
            <PlanWeeks weeks={showPast || upcoming.length === 0 ? site.plan.weeks : upcoming} />
          </>
        )}
      </Box>

      <Box component="section" aria-labelledby="portal-progress" sx={{ display: 'grid', gap: 1.5 }}>
        <Typography id="portal-progress" variant="h5" component="h2">
          {P.progressTitle}
        </Typography>
        {site.progress.length === 0 ? (
          <Card>
            <Typography color="text.secondary" sx={{ p: 2.5 }}>
              {P.noProgress}
            </Typography>
          </Card>
        ) : (
          <ProgressFeed records={site.progress} />
        )}
      </Box>

      {site.stages.length ? (
        <Section title={P.stages}>
          <TableContainer>
            <Table size="small" sx={headSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{P.stageName}</TableCell>
                  <TableCell align="right">{P.stageAmount}</TableCell>
                  <TableCell align="right">{P.stagePaid}</TableCell>
                  <TableCell align="right">{P.stageLeft}</TableCell>
                  <TableCell>{P.stageDue}</TableCell>
                  <TableCell>{P.status}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {site.stages.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      {s.name}
                      {s.milestone ? (
                        <Typography variant="body2" color="text.secondary">
                          {s.milestone}
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={s.amount} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={s.paid} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={s.balance} />
                    </TableCell>
                    <TableCell>{s.dueDate ? formatDate(s.dueDate) : t.common.notSet}</TableCell>
                    <TableCell>
                      <StatusChip
                        label={P.stageStatuses[s.status]}
                        tone={STAGE_STATUS_TONE[s.status]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Section>
      ) : null}

      {site.variations.length ? (
        <Section title={P.extraTitle}>
          <TableContainer>
            <Table size="small" sx={headSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{P.extraDate}</TableCell>
                  <TableCell>{P.extraDescription}</TableCell>
                  <TableCell align="right">{P.stageAmount}</TableCell>
                  <TableCell align="right">{P.stagePaid}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {site.variations.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>{formatDate(v.date)}</TableCell>
                    <TableCell>{v.description}</TableCell>
                    <TableCell align="right">
                      <MoneyText value={v.amount} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={v.paid} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Section>
      ) : null}

      <Section title={P.requests}>
        {site.requests.length === 0 ? (
          <Typography color="text.secondary" sx={{ p: 2.5 }}>
            {P.noRequests}
          </Typography>
        ) : (
          <Box sx={{ display: 'grid' }}>
            {site.requests.map((r) => (
              <Box
                key={r.id}
                sx={{
                  p: 2,
                  borderTop: 1,
                  borderColor: 'divider',
                  '&:first-of-type': { borderTop: 0 },
                }}
              >
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 600 }}>
                    <MoneyText value={r.amount} />
                  </Typography>
                  <StatusChip label={P.requestStatuses[r.status]} tone={REQUEST_TONE[r.status]} />
                  <Box sx={{ flex: 1 }} />
                  <Typography variant="body2" color="text.secondary">
                    {P.requestSent}: {formatDateTime(r.createdAt)}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {formatDate(r.paymentDate)} · {t.sites.payments.methods[r.method]}
                  {r.referenceNo ? ` · ${r.referenceNo}` : ''}
                  {r.forLabel ? ` · ${r.forLabel}` : ''}
                </Typography>
                {r.status === 'APPROVED' && r.receiptNo ? (
                  <Typography variant="body2">
                    {P.requestReceipt(r.receiptNo)}
                    {r.paymentVoided ? ` — ${P.requestVoided}` : ''}
                  </Typography>
                ) : null}
                {r.status === 'REJECTED' && r.rejectReason ? (
                  <Typography variant="body2" color="error.main">
                    {P.rejectedBecause(r.rejectReason)}
                  </Typography>
                ) : null}
                <Button size="small" href={fileUrl(r.slipFileId)} target="_blank" rel="noopener">
                  {P.viewSlip}
                </Button>
              </Box>
            ))}
          </Box>
        )}
      </Section>

      <Section title={P.receipts}>
        {site.receipts.length === 0 ? (
          <Typography color="text.secondary" sx={{ p: 2.5 }}>
            {P.noReceipts}
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small" sx={headSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{P.receiptNo}</TableCell>
                  <TableCell>{P.receiptDate}</TableCell>
                  <TableCell>{P.receiptFor}</TableCell>
                  <TableCell align="right">{P.receiptAmount}</TableCell>
                  <TableCell>{P.status}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {site.receipts.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.receiptNo}</TableCell>
                    <TableCell>{formatDate(r.paymentDate)}</TableCell>
                    <TableCell>{r.forLabel ?? t.common.notSet}</TableCell>
                    <TableCell align="right">
                      <MoneyText value={r.amount} strike={r.status === 'VOIDED'} />
                    </TableCell>
                    <TableCell>
                      <StatusChip
                        label={P.receiptStatuses[r.status]}
                        tone={r.status === 'RECORDED' ? 'success' : 'neutral'}
                      />
                    </TableCell>
                    <TableCell>
                      {r.slipFileId ? (
                        <Button
                          size="small"
                          href={fileUrl(r.slipFileId)}
                          target="_blank"
                          rel="noopener"
                        >
                          {P.viewReceiptSlip}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Section>

      {site.photoFileIds.length ? (
        <Section title={P.photos}>
          <Box
            sx={{
              p: 2,
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            }}
          >
            {site.photoFileIds.map((id) => (
              // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file
              <img
                key={id}
                loading="lazy"
                decoding="async"
                src={fileUrl(id)}
                alt=""
                style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8 }}
              />
            ))}
          </Box>
        </Section>
      ) : null}

      <Typography variant="body2" color="text.secondary" align="center">
        {P.help}
      </Typography>

      {paying ? (
        <PayRequestDialog
          site={site}
          onClose={() => setPaying(false)}
          onSent={() => {
            setPaying(false);
            router.refresh();
          }}
        />
      ) : null}
    </Box>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6" component="p" sx={{ fontWeight: strong ? 700 : 500 }}>
        <MoneyText value={value} />
      </Typography>
    </Box>
  );
}
