import 'server-only';
import { Document, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer';
import type { ReactElement } from 'react';
import type { DocumentView, Letterhead } from '@/lib/documents';
import { t } from '@/lib/strings/en';
import { C, kit, LetterheadHeader, PdfFooter, type PdfLogoData } from './pdf-kit';

const P = t.documents.pdf;

const own = StyleSheet.create({
  title: { fontWeight: 'bold', fontSize: 14, marginTop: 20, marginBottom: 12 },
  infoRow: { flexDirection: 'row', gap: 4, marginBottom: 16 },
  infoBox: {
    flexGrow: 1,
    flexBasis: 0,
    backgroundColor: C.panel,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  infoFirst: { borderLeftWidth: 3, borderColor: C.blue },
  infoValue: { fontWeight: 'bold', fontSize: 11 },
  block: { marginBottom: 14 },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.navy,
    color: C.white,
    fontWeight: 'bold',
    fontSize: 7,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    paddingVertical: 10,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 0.75,
    borderColor: C.line,
  },
  cNo: { width: 30, paddingLeft: 10 },
  cDesc: { flexGrow: 1, flexBasis: 0, paddingHorizontal: 8 },
  cQty: { width: 118, textAlign: 'center', paddingHorizontal: 4 },
  cAmount: { width: 100, textAlign: 'right', paddingRight: 10 },
  rowNo: { fontWeight: 'bold', color: C.blue },
  qtyText: { color: C.muted, fontSize: 8.5 },
  amount: { fontWeight: 'bold', fontSize: 10 },
  sumRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingVertical: 3 },
  sumLabel: { width: 140, textAlign: 'right', color: C.muted, paddingRight: 10 },
  sumValue: { width: 100, textAlign: 'right', paddingRight: 10 },
  totalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.orange,
    color: C.white,
    paddingVertical: 9,
    marginTop: 2,
  },
  totalLabel: {
    width: 118,
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 8,
    letterSpacing: 3,
    paddingRight: 18,
  },
  totalValue: {
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'right',
    paddingRight: 10,
    minWidth: 100,
  },
  asAt: { fontSize: 7.5, color: C.muted, textAlign: 'right', paddingRight: 10, marginTop: 2 },
  bullet: { flexDirection: 'row', marginBottom: 3 },
  dot: { width: 12, color: C.blue, fontWeight: 'bold' },
  bulletText: { flexGrow: 1, flexBasis: 0 },
  para: {},
  panel: { backgroundColor: C.panel, padding: 10, borderLeftWidth: 3, borderColor: C.blue },
  watermark: {
    position: 'absolute',
    top: 330,
    left: 44,
    right: 44,
    textAlign: 'center',
    fontSize: 96,
    fontWeight: 'bold',
    color: '#9aa5b1',
    opacity: 0.16,
    transform: 'rotate(-35deg)',
  },
});

const s = { ...kit, ...own };

/** The table is headed "Amount (LKR)", so figures under it print without "Rs". */
const lkr = (v: string): string => v.replace(/^(-?)Rs /, '$1');

const linesOf = (text: string | null): string[] =>
  (text ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

function Bullets({ label, text }: { label: string; text: string | null }) {
  const items = linesOf(text);
  if (!items.length) return null;
  return (
    <View style={s.block}>
      <Text style={s.label}>{label}</Text>
      {items.map((item, i) => (
        <View key={i} style={s.bullet} wrap={false}>
          <Text style={s.dot}>•</Text>
          <Text style={s.bulletText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function Paragraph({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <View style={s.block}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.para}>{text}</Text>
    </View>
  );
}

function Sum({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.sumRow} wrap={false}>
      <Text style={s.sumLabel}>{label}</Text>
      <Text style={s.sumValue}>{value}</Text>
    </View>
  );
}

function Items({ view }: { view: DocumentView }) {
  const { totals, siteFigures } = view;
  return (
    <View style={s.block}>
      <View style={s.tableHead} fixed>
        <Text style={s.cNo}>#</Text>
        <Text style={s.cDesc}>{P.description}</Text>
        <Text style={s.cQty}>{P.quantityRate}</Text>
        <Text style={s.cAmount}>{P.amountLkr}</Text>
      </View>
      {view.lines.map((l, i) => (
        <View key={i} style={s.row} wrap={false}>
          <Text style={[s.cNo, s.rowNo]}>{i + 1}</Text>
          <Text style={s.cDesc}>{l.description}</Text>
          <Text style={[s.cQty, s.qtyText]}>{l.qtyRate}</Text>
          <Text style={[s.cAmount, s.amount]}>{l.amountPlain}</Text>
        </View>
      ))}
      <View wrap={false}>
        {totals.hasBreakdown ? (
          <View style={{ marginTop: 4 }}>
            <Sum label={P.subtotal} value={lkr(totals.subtotal)} />
            {totals.hasDiscount ? (
              <Sum label={P.discount} value={`- ${lkr(totals.discount)}`} />
            ) : null}
            {totals.vatPercent !== null ? (
              <Sum label={P.vat(totals.vatPercent)} value={lkr(totals.vatAmount)} />
            ) : null}
          </View>
        ) : null}
        <View style={s.totalBar}>
          <View style={{ flexGrow: 1 }} />
          <Text style={s.totalLabel}>{P.total.toUpperCase()}</Text>
          <Text style={s.totalValue}>{totals.totalLkr}</Text>
        </View>
        {siteFigures ? (
          <View style={{ marginTop: 6 }}>
            <Sum label={P.received} value={lkr(siteFigures.received)} />
            <Sum label={P.balance} value={lkr(siteFigures.balance)} />
            <Text style={s.asAt}>{P.asAt(siteFigures.asAt)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export interface DocumentPdfProps {
  view: DocumentView;
  letterhead: Letterhead;
  logo: PdfLogoData;
}

/**
 * One A4 document in the company's quotation style: logo and name, the type in spaced capitals,
 * a blue rule, info boxes, a navy items table, an orange total bar, bullet notes and a footer.
 */
export function DocumentPdf({
  view,
  letterhead,
  logo,
}: DocumentPdfProps): ReactElement<DocumentProps> {
  const boxes = [
    { label: P.number(view.typeLabel), value: view.ref || P.draftNumber },
    view.issueDate ? { label: P.date, value: view.issueDate } : null,
    view.validUntil ? { label: P.validUntil, value: view.validUntil } : null,
    view.dueDate ? { label: P.dueDate, value: view.dueDate } : null,
  ].filter((b): b is { label: string; value: string } => b !== null);

  return (
    <Document
      title={[view.typeLabel, view.ref].filter(Boolean).join(' ')}
      subject={view.title}
      author={letterhead.name}
      creator={letterhead.name}
      producer={letterhead.name}
      language="en"
    >
      <Page size="A4" style={s.page}>
        <LetterheadHeader letterhead={letterhead} logo={logo} docType={view.typeLabel} />

        <Text style={s.title}>{view.title}</Text>

        <View style={s.infoRow}>
          {boxes.map((b, i) => (
            <View key={b.label} style={i === 0 ? [s.infoBox, s.infoFirst] : s.infoBox}>
              <Text style={s.label}>{b.label}</Text>
              <Text style={s.infoValue}>{b.value}</Text>
            </View>
          ))}
        </View>

        <Paragraph label={P.preparedFor} text={view.toBlock} />
        <Paragraph label={P.scope} text={view.scope} />

        {view.lines.length ? <Items view={view} /> : null}

        <Bullets label={P.notes} text={view.notes} />
        <Bullets label={P.terms} text={view.terms} />

        {letterhead.bankDetails ? (
          <View style={[s.block, s.panel]} wrap={false}>
            <Text style={s.label}>{P.bank}</Text>
            <Text style={s.para}>{letterhead.bankDetails}</Text>
          </View>
        ) : null}

        <PdfFooter
          letterhead={letterhead}
          pageLabel={P.footerRef(view.typeLabel, view.ref)}
          page={P.page}
        />
        {view.watermark ? (
          <Text style={s.watermark} fixed>
            {P.watermark[view.watermark]}
          </Text>
        ) : null}
      </Page>
    </Document>
  );
}
