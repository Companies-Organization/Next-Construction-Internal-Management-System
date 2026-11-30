'use client';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ViewPdfButton } from '@/components/documents/PdfViewer';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { DetailList } from '@/components/DetailList';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { MoneyText } from '@/components/MoneyText';
import { CardTitle, payTableSx, Stat, StatStrip } from '@/components/payroll/ui';
import { DOCUMENT_STATUS_TONE, documentActions, documentView } from '@/lib/documents';
import { formatDateTime } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { t } from '@/lib/strings/en';
import type { HistoryEntry } from '@/server/services/audit.service';
import type { DocumentDetail, DocumentLink } from '@/server/services/document.service';
import { convertToInvoiceAction, reviseDocumentAction } from '../actions';
import { VoidDocumentDialog } from './DocumentDialogs';

const S = t.documents;

function DocLink({ link }: { link: DocumentLink | null }) {
  if (!link) return null;
  return (
    <MuiLink component={Link} href={`/documents/${link.id}`} underline="hover">
      {link.ref} · {S.statuses[link.status]}
    </MuiLink>
  );
}

const linkValue = (link: DocumentLink | null) => (link ? <DocLink link={link} /> : null);

const fieldLabel = (field: string): string =>
  (S.f as Record<string, string>)[field] ??
  { items: S.sections.lines, ref: S.f.number, reason: S.voidReason, invoiceDraft: S.f.convertedTo }[
    field
  ] ??
  field;

const showHistoryValue = (field: string, v: unknown): string | undefined =>
  ['total', 'discount'].includes(field) ? formatLkr(String(v)) : undefined;

/** An issued, superseded or voided document: read-only, with Revise, Void, Convert and PDF. */
export function DocumentDetailView({
  doc: d,
  history,
}: {
  doc: DocumentDetail;
  history: HistoryEntry[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [voiding, setVoiding] = useState(false);
  const [busy, setBusy] = useState(false);
  const can = documentActions(d.status, d.type);
  const view = documentView(d);

  const revise = async () => {
    if (!(await confirm({ title: S.reviseTitle, body: S.reviseBody, confirmLabel: S.revise })))
      return;
    setBusy(true);
    const res = await reviseDocumentAction({ id: d.id });
    setBusy(false);
    if (!res.ok) return notify.error(res.error);
    notify.success(S.revised(res.data.ref));
    router.push(`/documents/${res.data.id}`);
    router.refresh();
  };

  const convert = async () => {
    if (!(await confirm({ title: S.convertTitle, body: S.convertBody, confirmLabel: S.convert })))
      return;
    setBusy(true);
    const res = await convertToInvoiceAction({ id: d.id });
    setBusy(false);
    if (!res.ok) return notify.error(res.error);
    notify.success(S.converted);
    router.push(`/documents/${res.data.id}`);
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {d.title}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={view.ref}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={S.statuses[d.status]} tone={DOCUMENT_STATUS_TONE[d.status]} />
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {view.typeLabel} · {d.clientName ?? d.toBlock.split('\n')[0]}
              {view.issueDate ? ` · ${view.issueDate}` : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <ViewPdfButton id={d.id} title={[view.typeLabel, view.ref].filter(Boolean).join(' ')} />
            {can.revise ? (
              <Button
                variant="outlined"
                startIcon={<EditNoteOutlined />}
                disabled={busy}
                onClick={() => void revise()}
              >
                {S.revise}
              </Button>
            ) : null}
            {can.convert ? (
              <Button
                variant="outlined"
                startIcon={<ReceiptLongOutlined />}
                disabled={busy}
                onClick={() => void convert()}
              >
                {S.convert}
              </Button>
            ) : null}
            {can.void ? (
              <Button
                variant="outlined"
                color="error"
                startIcon={<BlockOutlined />}
                onClick={() => setVoiding(true)}
              >
                {S.void}
              </Button>
            ) : null}
          </Box>
        </Box>
        {d.status === 'VOIDED' ? (
          <Alert severity="warning" sx={{ borderRadius: 0 }}>
            {S.voidedBy(
              d.voidedByName ?? '',
              d.voidedAt ? formatDateTime(d.voidedAt) : '',
              d.voidReason ?? '',
            )}
          </Alert>
        ) : null}
        {d.status === 'SUPERSEDED' && d.next ? (
          <Alert severity="info" sx={{ borderRadius: 0 }}>
            {S.f.next}: <DocLink link={d.next} />
          </Alert>
        ) : null}
        <StatStrip columns={view.siteFigures ? 5 : 3}>
          <Stat label={S.f.subtotal} value={view.totals.subtotal} />
          <Stat
            label={
              view.totals.vatPercent === null ? S.f.vat : `${S.f.vat} ${view.totals.vatPercent}%`
            }
            value={view.totals.vatAmount}
          />
          <Stat label={S.f.total} value={view.totals.total} />
          {view.siteFigures ? (
            <>
              <Stat
                label={S.f.received}
                value={view.siteFigures.received}
                color="success.dark"
                hint={S.asAt(view.siteFigures.asAt)}
              />
              <Stat
                label={S.f.balance}
                value={view.siteFigures.balance}
                hint={S.asAt(view.siteFigures.asAt)}
              />
            </>
          ) : null}
        </StatStrip>
      </Card>

      <Card>
        <CardTitle title={S.sections.to} />
        <Box sx={{ p: 2.5, display: 'grid', gap: 2 }}>
          <Typography sx={{ whiteSpace: 'pre-line' }}>{d.toBlock}</Typography>
          <DetailList
            columns={3}
            items={[
              {
                label: S.f.client,
                value: d.clientId ? (
                  <MuiLink component={Link} href={`/clients/${d.clientId}`} underline="hover">
                    {d.clientName}
                  </MuiLink>
                ) : null,
              },
              {
                label: S.f.site,
                value: d.siteId ? (
                  <MuiLink component={Link} href={`/sites/${d.siteId}`} underline="hover">
                    {d.siteLabel}
                  </MuiLink>
                ) : null,
              },
              { label: S.f.issueDate, value: view.issueDate },
              d.type === 'INVOICE'
                ? { label: S.f.dueDate, value: view.dueDate }
                : { label: S.f.validUntil, value: view.validUntil },
              {
                label: S.detail.issuedBy,
                value: d.issuedByName
                  ? S.detail.by(d.issuedByName, formatDateTime(d.issuedAt))
                  : null,
              },
              { label: S.f.source, value: linkValue(d.source) },
              { label: S.f.previous, value: linkValue(d.previous) },
              { label: S.f.next, value: linkValue(d.next) },
              { label: S.f.convertedTo, value: linkValue(d.convertedTo) },
            ]}
          />
        </Box>
      </Card>

      {view.scope ? (
        <Card>
          <CardTitle title={S.sections.scope} />
          <Typography sx={{ p: 2.5, whiteSpace: 'pre-line' }}>{view.scope}</Typography>
        </Card>
      ) : null}

      <Card>
        <CardTitle title={S.detail.lines} />
        {d.lines.length === 0 ? (
          <Typography sx={{ p: 2.5 }} color="text.secondary">
            {S.noLines}
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small" sx={payTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{S.f.description}</TableCell>
                  <TableCell align="right">{S.f.quantity}</TableCell>
                  <TableCell align="right">{S.f.rate}</TableCell>
                  <TableCell align="right">{S.f.amount}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {d.lines.map((l, i) => (
                  <TableRow key={i} hover>
                    <TableCell sx={{ fontWeight: 500, whiteSpace: 'normal !important' }}>
                      {l.description}
                    </TableCell>
                    <TableCell align="right">
                      {view.lines[i]?.quantity} {l.unit ?? ''}
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={l.rate} />
                    </TableCell>
                    <TableCell align="right">
                      <MoneyText value={l.amount} />
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell colSpan={3}>{S.f.subtotal}</TableCell>
                  <TableCell align="right">
                    <MoneyText value={d.subtotal} />
                  </TableCell>
                </TableRow>
                {view.totals.hasDiscount ? (
                  <TableRow>
                    <TableCell colSpan={3}>{S.f.discount}</TableCell>
                    <TableCell align="right">
                      <MoneyText value={d.discount} />
                    </TableCell>
                  </TableRow>
                ) : null}
                {view.totals.vatPercent !== null ? (
                  <TableRow>
                    <TableCell colSpan={3}>{`${S.f.vat} ${view.totals.vatPercent}%`}</TableCell>
                    <TableCell align="right">
                      <MoneyText value={d.vatAmount} />
                    </TableCell>
                  </TableRow>
                ) : null}
                <TableRow>
                  <TableCell colSpan={3} sx={{ fontWeight: 600 }}>
                    {S.f.total}
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}>
                    <MoneyText value={d.total} strike={d.status === 'VOIDED'} />
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {view.siteFigures ? (
          <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 1.5 }}>
            {S.siteFiguresNote}
          </Typography>
        ) : null}
      </Card>

      {view.notes || view.terms ? (
        <Card>
          <CardTitle title={S.sections.notes} />
          <Box sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
            {view.notes ? (
              <Typography sx={{ whiteSpace: 'pre-line' }}>{view.notes}</Typography>
            ) : null}
            {view.terms ? (
              <Typography color="text.secondary" sx={{ whiteSpace: 'pre-line' }}>
                {view.terms}
              </Typography>
            ) : null}
          </Box>
        </Card>
      ) : null}

      <Card>
        <CardTitle title={S.detail.history} />
        <Box sx={{ p: 2.5 }}>
          <HistoryTimeline
            history={history}
            fieldLabel={fieldLabel}
            formatValue={showHistoryValue}
          />
        </Box>
      </Card>

      {voiding ? (
        <VoidDocumentDialog
          id={d.id}
          documentRef={view.ref}
          onClose={() => setVoiding(false)}
          onSaved={() => {
            setVoiding(false);
            router.refresh();
          }}
        />
      ) : null}
    </Box>
  );
}
