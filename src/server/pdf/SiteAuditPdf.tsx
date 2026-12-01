import 'server-only';
import { Document, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import type { Letterhead } from '@/lib/documents';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { periodLabel, type AuditLine, type AuditOutKind } from '@/lib/site-audit';
import { cmpMoney, sumMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { SiteAudit } from '@/server/services/site-audit.service';
import { C, kit, LetterheadHeader, PdfFooter, type PdfLogoData } from './pdf-kit';

const P = t.siteAudit.pdf;
const K = t.siteAudit.kinds;

/** Figures sit under "Amount (LKR)" headings, so they print without "Rs". */
const lkr = (v: string): string => formatLkr(v).replace(/^(-?)Rs /, '$1');

const own = StyleSheet.create({
  title: { fontWeight: 'bold', fontSize: 14, marginTop: 18, marginBottom: 10 },
  infoRow: { flexDirection: 'row', gap: 4, marginBottom: 6 },
  infoBox: {
    flexGrow: 1,
    flexBasis: 0,
    backgroundColor: C.panel,
    paddingVertical: 6,
    paddingHorizontal: 9,
  },
  infoFirst: { borderLeftWidth: 3, borderColor: C.blue },
  infoValue: { fontWeight: 'bold', fontSize: 9.5 },
  section: {
    fontWeight: 'bold',
    fontSize: 11,
    color: C.blue,
    marginTop: 16,
    marginBottom: 6,
    paddingBottom: 3,
    borderBottomWidth: 0.75,
    borderColor: C.line,
  },
  subTitle: { fontWeight: 'bold', fontSize: 9, marginTop: 8, marginBottom: 4, color: C.navy },
  note: { fontSize: 7.5, color: C.muted, marginTop: 3 },
  muted: { color: C.muted },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.navy,
    color: C.white,
    fontWeight: 'bold',
    fontSize: 6.5,
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 4.5,
    borderBottomWidth: 0.5,
    borderColor: C.line,
    fontSize: 8,
  },
  rowStrong: { fontWeight: 'bold', backgroundColor: C.panel },
  cell: { paddingHorizontal: 4 },
  right: { textAlign: 'right' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3.5 },
  kvIndent: { paddingLeft: 12 },
  kvLine: { borderBottomWidth: 0.5, borderColor: C.line },
  kvStrong: { fontWeight: 'bold' },
  twoCols: { flexDirection: 'row', gap: 18 },
  col: { flexGrow: 1, flexBasis: 0 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: C.orange,
    color: C.white,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 4,
  },
  barLabel: { fontWeight: 'bold', fontSize: 8, letterSpacing: 2, textTransform: 'uppercase' },
  barValue: { fontWeight: 'bold', fontSize: 13 },
  ok: { color: C.blue, fontWeight: 'bold' },
});
const s = { ...kit, ...own };

// ---------- Small parts ----------

interface Col {
  label: string;
  width?: number;
  flex?: number;
  right?: boolean;
}

const cellStyle = (c: Col) => ({
  ...s.cell,
  ...(c.width ? { width: c.width } : { flexGrow: c.flex ?? 1, flexBasis: 0 }),
  ...(c.right ? s.right : {}),
});

/** A table whose head repeats on every page the table runs onto, and whose rows never split. */
function Table({
  cols,
  rows,
  strong = [],
  empty,
}: {
  cols: Col[];
  rows: ReactNode[][];
  strong?: number[];
  empty?: string;
}) {
  if (!rows.length) return empty ? <Text style={s.muted}>{empty}</Text> : null;
  return (
    <View>
      <View style={s.head} fixed>
        {cols.map((c, i) => (
          <Text key={i} style={cellStyle(c)}>
            {c.label}
          </Text>
        ))}
      </View>
      {rows.map((cells, r) => (
        <View key={r} style={strong.includes(r) ? [s.row, s.rowStrong] : s.row} wrap={false}>
          {cells.map((cell, i) => (
            <Text key={i} style={cellStyle(cols[i]!)}>
              {cell}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Sections are flat (a title, then its content, straight on the page): the page only keeps a
 * title with what follows it (`minPresenceAhead`) when both are direct children of the page.
 */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Text style={s.section} minPresenceAhead={120}>
        {title}
      </Text>
      {children}
    </>
  );
}

function Kv({
  label,
  value,
  strong,
  indent,
  line = true,
}: {
  label: string;
  value: string;
  strong?: boolean;
  indent?: boolean;
  line?: boolean;
}) {
  return (
    <View style={[s.kv, ...(line ? [s.kvLine] : []), ...(strong ? [s.kvStrong] : [])]} wrap={false}>
      <Text style={indent ? s.kvIndent : undefined}>{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

function Bar({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.bar} wrap={false}>
      <Text style={s.barLabel}>{label}</Text>
      <Text style={s.barValue}>{value}</Text>
    </View>
  );
}

// ---------- Line tables ----------

const LINE_COLS: Col[] = [
  { label: P.date, width: 46 },
  { label: P.no, width: 58 },
  { label: P.details, flex: 1.3 },
  { label: P.methodRef, flex: 1 },
  { label: P.recordedBy, width: 62 },
  { label: P.amountLkr, width: 58, right: true },
];

const lineRow = (l: AuditLine): ReactNode[] => [
  formatDate(l.date),
  l.ref,
  l.note ? `${l.details} ${l.note}` : l.details,
  l.methodRef,
  l.recordedBy,
  lkr(l.amount),
];

const OUT_GROUPS: { key: string; title: string; kinds: AuditOutKind[] }[] = [
  { key: 'wages', title: P.outSections.wages, kinds: ['WAGES', 'WAGES_ADVANCE'] },
  { key: 'deliveries', title: P.outSections.deliveries, kinds: ['SUPPLIER_DELIVERY'] },
  { key: 'hires', title: P.outSections.hires, kinds: ['SUPPLIER_HIRE'] },
  { key: 'repairs', title: P.outSections.repairs, kinds: ['REPAIR'] },
  { key: 'purchases', title: P.outSections.purchases, kinds: ['MACHINE_PURCHASE'] },
  { key: 'expenses', title: P.outSections.expenses, kinds: ['EXPENSE'] },
];

function Summary({ a }: { a: SiteAudit }) {
  const c = a.costs;
  const S = P.summary;
  const loss = cmpMoney(c.profit, '0') < 0;
  return (
    <Section title={P.sections.summary}>
      <View style={s.twoCols}>
        <View style={s.col}>
          <Kv label={S.contract} value={lkr(a.contractValue)} />
          <Kv label={S.extra} value={lkr(a.extraWork)} />
          <Kv label={S.totalDue} value={lkr(c.totalDue)} strong />
          <Kv label={S.received} value={lkr(c.received)} />
          <Kv label={S.outstanding} value={lkr(c.outstanding)} strong />
          <View style={{ marginTop: 8 }}>
            <Kv label={S.budget} value={c.budget ? lkr(c.budget) : S.noBudget} />
            {c.budget ? (
              <Kv
                label={S.budgetUsed(c.budgetUsedPercent ?? 0)}
                value={lkr(c.total)}
                line={false}
              />
            ) : null}
          </View>
        </View>
        <View style={s.col}>
          <Kv label={S.labourInRuns} value={lkr(c.labourInRuns)} />
          <Kv label={S.labourEstimated} value={lkr(c.labourEstimated)} />
          <Kv label={S.materials} value={lkr(c.materials)} />
          <Kv label={S.transport} value={lkr(c.transport)} />
          <Kv label={S.repairs} value={lkr(c.repairs)} />
          <Kv label={S.machineHire} value={lkr(c.machineHire)} />
          <Kv label={S.machinePurchase} value={lkr(c.machinePurchase)} />
          <Kv label={S.expenses} value={lkr(c.expenses)} />
          {a.expensesByType.map((e) => (
            <Kv key={e.typeId} label={e.typeName} value={lkr(e.total)} indent />
          ))}
          <Kv label={S.totalCost} value={lkr(c.total)} strong />
          <Kv label={loss ? S.loss : S.profit} value={lkr(c.profit)} strong line={false} />
        </View>
      </View>
      <Text style={s.note}>{S.asAt(formatDate(a.asAt))}</Text>
    </Section>
  );
}

function CashSummary({ a }: { a: SiteAudit }) {
  const T = a.totals;
  const Cc = P.cash;
  return (
    <Section title={P.sections.cash}>
      <Kv
        label={a.period.from ? Cc.carried(formatDate(a.period.from)) : Cc.opening}
        value={lkr(a.flow.opening)}
        strong
      />
      <Kv label={`${Cc.moneyIn}: ${K.CLIENT_PAYMENT}`} value={lkr(T.byKind.CLIENT_PAYMENT)} />
      {OUT_GROUPS.flatMap((g) => g.kinds).map((k) => (
        <Kv key={k} label={`${Cc.moneyOut}: ${K[k]}`} value={`- ${lkr(T.byKind[k])}`} />
      ))}
      <Bar label={Cc.closing} value={lkr(a.flow.closing)} />
    </Section>
  );
}

function MoneyIn({ a }: { a: SiteAudit }) {
  const rows = a.flow.rows.filter((l) => l.direction === 'in');
  return (
    <Section title={P.sections.moneyIn}>
      <Table cols={LINE_COLS} rows={rows.map(lineRow)} empty={P.none} />
      {rows.length ? <Kv label={P.totalIn} value={lkr(a.totals.in)} strong line={false} /> : null}
    </Section>
  );
}

function MoneyOut({ a }: { a: SiteAudit }) {
  return (
    <Section title={P.sections.moneyOut}>
      {OUT_GROUPS.map((g) => {
        const rows = a.flow.rows.filter((l) => (g.kinds as string[]).includes(l.kind));
        return (
          <Fragment key={g.key}>
            <Text style={s.subTitle} minPresenceAhead={100}>
              {g.title}
            </Text>
            <Table cols={LINE_COLS} rows={rows.map(lineRow)} empty={P.none} />
            {rows.length ? (
              <Kv
                label={P.subtotal(g.title)}
                value={lkr(sumMoney(g.kinds.map((k) => a.totals.byKind[k])))}
                strong
                line={false}
              />
            ) : null}
          </Fragment>
        );
      })}
      <Kv label={P.totalOut} value={lkr(a.totals.out)} strong line={false} />
    </Section>
  );
}

const FLOW_COLS: Col[] = [
  { label: P.date, width: 46 },
  { label: P.no, width: 66 },
  { label: P.details, flex: 1 },
  { label: `${P.cash.moneyIn}`, width: 62, right: true },
  { label: `${P.cash.moneyOut}`, width: 62, right: true },
  { label: P.balance, width: 70, right: true },
];

function Flow({ a }: { a: SiteAudit }) {
  const rows: ReactNode[][] = [
    [
      '',
      '',
      a.period.from ? P.cash.carried(formatDate(a.period.from)) : P.cash.opening,
      '',
      '',
      lkr(a.flow.opening),
    ],
    ...a.flowRows.map((r) => [
      formatDate(r.date),
      r.ref,
      r.note ? `${r.details} ${r.note}` : r.details,
      r.direction === 'in' ? lkr(r.amount) : '',
      r.direction === 'out' ? lkr(r.amount) : '',
      lkr(r.balance),
    ]),
    ['', '', P.cash.closing, lkr(a.flow.totalIn), lkr(a.flow.totalOut), lkr(a.flow.closing)],
  ];
  return (
    <Section title={P.sections.flow}>
      <Table cols={FLOW_COLS} rows={rows} strong={[0, rows.length - 1]} />
    </Section>
  );
}

function Owed({ a }: { a: SiteAudit }) {
  const O = P.owed;
  const bill = (title: string, rows: SiteAudit['owed']['suppliers']) => (
    <>
      <Text style={s.subTitle} minPresenceAhead={100}>
        {title}
      </Text>
      <Table
        cols={[
          { label: O.bill, width: 62 },
          { label: P.details, flex: 1 },
          { label: O.billed, width: 62, right: true },
          { label: O.paid, width: 62, right: true },
          { label: O.owed, width: 62, right: true },
        ]}
        rows={rows.map((r) => [r.no, r.name, lkr(r.billed), lkr(r.paid), lkr(r.owed)])}
        empty={O.none}
      />
    </>
  );
  return (
    <Section title={P.sections.owed}>
      <Kv label={O.client} value={lkr(a.owed.client)} strong />
      {bill(O.suppliers, a.owed.suppliers)}
      {bill(O.hires, a.owed.hires)}
      <>
        <Text style={s.subTitle} minPresenceAhead={100}>
          {O.workers}
        </Text>
        <Table
          cols={[
            { label: O.bill, width: 62 },
            { label: O.employee, flex: 1 },
            { label: O.siteAmount, width: 62, right: true },
            { label: O.paidShare, width: 62, right: true },
            { label: O.owed, width: 62, right: true },
          ]}
          rows={a.owed.workers.map((w) => [
            w.payRunNo,
            w.employee,
            lkr(w.siteAmount),
            lkr(w.paidShare),
            lkr(w.owed),
          ])}
          empty={O.none}
        />
      </>
      <Kv label={O.estimate} value={lkr(a.owed.estimate)} />
      <Bar label={O.total} value={lkr(a.owed.total)} />
      <Text style={s.note}>{O.note}</Text>
    </Section>
  );
}

function Voided({ a }: { a: SiteAudit }) {
  const V = P.voided;
  return (
    <Section title={P.sections.voided}>
      <Text style={s.subTitle} minPresenceAhead={100}>
        {V.voided}
      </Text>
      <Table
        cols={[
          { label: P.date, width: 46 },
          { label: V.what, width: 62 },
          { label: P.no, width: 54 },
          { label: P.details, flex: 1 },
          { label: P.amountLkr, width: 56, right: true },
          { label: V.voidedBy, width: 90 },
          { label: V.reason, flex: 1 },
        ]}
        rows={a.voided.map((v) => [
          formatDate(v.date),
          v.what,
          v.ref,
          v.amountNote ? `${v.details}\n${v.amountNote}` : v.details,
          lkr(v.amount),
          V.by(v.voidedBy, v.voidedAt),
          v.reason,
        ])}
        empty={V.none}
      />
      <Text style={s.subTitle} minPresenceAhead={100}>
        {V.corrected}
      </Text>
      <Table
        cols={[
          { label: P.date, width: 46 },
          { label: V.what, width: 80 },
          { label: P.no, width: 54 },
          { label: V.change, flex: 1 },
          { label: V.changedBy, width: 100 },
        ]}
        rows={a.corrections.map((c) => [
          formatDate(c.date),
          c.what,
          c.ref,
          c.change,
          V.by(c.by, c.at),
        ])}
        empty={V.none}
      />
    </Section>
  );
}

function Checks({ a }: { a: SiteAudit }) {
  const K2 = P.check;
  return (
    <Section title={P.sections.check}>
      {[
        K2.in(lkr(a.check.totalIn), lkr(a.costs.received)),
        K2.out(lkr(a.check.totalOut), lkr(a.costs.paidOut)),
        K2.closing(lkr(a.costs.cash)),
        K2.owed(lkr(a.check.owed)),
      ].map((line) => (
        <View key={line} style={{ flexDirection: 'row', gap: 8, paddingVertical: 2 }} wrap={false}>
          <Text style={s.ok}>{K2.ok}</Text>
          <Text>{line}</Text>
        </View>
      ))}
      <Text style={s.note}>{K2.liveNote}</Text>
    </Section>
  );
}

// ---------- The document ----------

export interface SiteAuditPdfProps {
  audit: SiteAudit;
  letterhead: Letterhead;
  logo: PdfLogoData;
}

/** The site audit as an A4 PDF in the company's template: letterhead, brand font and colours. */
export function SiteAuditPdf({
  audit: a,
  letterhead,
  logo,
}: SiteAuditPdfProps): ReactElement<DocumentProps> {
  const boxes = [
    { label: P.site, value: a.site.siteNo },
    { label: P.client, value: a.site.clientName },
    { label: P.period, value: periodLabel(a.period, P.wholeProject) },
    { label: P.printed, value: P.printedOn(a.printedAt, a.printedBy) },
  ];
  return (
    <Document
      title={`${P.docType} ${a.site.siteNo}`}
      subject={P.title(a.site.siteNo, a.site.name)}
      author={letterhead.name}
      creator={letterhead.name}
      producer={letterhead.name}
      language="en"
    >
      <Page size="A4" style={s.page}>
        <LetterheadHeader letterhead={letterhead} logo={logo} docType={P.docType} />
        <Text style={s.title}>{P.title(a.site.siteNo, a.site.name)}</Text>
        <View style={s.infoRow}>
          {boxes.map((b, i) => (
            <View key={b.label} style={i === 0 ? [s.infoBox, s.infoFirst] : s.infoBox}>
              <Text style={s.label}>{b.label}</Text>
              <Text style={s.infoValue}>{b.value}</Text>
            </View>
          ))}
        </View>
        <Summary a={a} />
        <CashSummary a={a} />
        <MoneyIn a={a} />
        <MoneyOut a={a} />
        <Flow a={a} />
        <Owed a={a} />
        <Voided a={a} />
        <Checks a={a} />
        <PdfFooter letterhead={letterhead} pageLabel={P.footerRef(a.site.siteNo)} page={P.page} />
      </Page>
    </Document>
  );
}
