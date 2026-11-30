import Decimal from 'decimal.js';
import { formatDateValue } from './format';
import { formatLkr } from './money';
import { money } from './site-money';
import type { StatusTone } from '@/components/feedback/StatusChip';
import { formatQty } from './suppliers';
import { t } from './strings/en';

/** Proposals, quotations and invoices: constants, money maths and the shared view model. */

export const DOCUMENT_TYPES = ['PROPOSAL', 'QUOTATION', 'INVOICE'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/**
 * Types the admin can make and see. Proposals are paused (owner, 2026-11-29): the database,
 * the service and old records keep them, so adding 'PROPOSAL' back here brings them back.
 */
export const OFFERED_DOCUMENT_TYPES = [
  'QUOTATION',
  'INVOICE',
] as const satisfies readonly DocumentType[];

export const DOCUMENT_STATUSES = ['DRAFT', 'ISSUED', 'SUPERSEDED', 'VOIDED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const DOCUMENT_PREFIX: Record<DocumentType, string> = {
  PROPOSAL: 'PRO',
  QUOTATION: 'QUO',
  INVOICE: 'INV',
};

/** Largest amount a numeric(14,2) column holds. */
export const MAX_MONEY = '999999999999.99';
export const MAX_LINES = 100;

export const DOCUMENT_STATUS_TONE: Record<DocumentStatus, StatusTone> = {
  DRAFT: 'neutral',
  ISSUED: 'success',
  SUPERSEDED: 'neutral',
  VOIDED: 'error',
};

export const formatDocumentNo = (type: DocumentType, n: number): string =>
  `${DOCUMENT_PREFIX[type]}-${String(n).padStart(4, '0')}`;

/** Revision 1 prints no label. */
export const revisionLabel = (revision: number): string => (revision > 1 ? `Rev ${revision}` : '');

/** "QUO-0001 Rev 2"; empty while a draft has no number yet. */
export function documentRef(number: string | null, revision: number): string {
  if (!number) return '';
  return [number, revisionLabel(revision)].filter(Boolean).join(' ');
}

const D = (v: string | number | null | undefined) => new Decimal(v || 0);
const date = (v: string | null): string => (v ? formatDateValue(v) : '');

/** Line amount: quantity × rate, half up to the cent. */
export const lineAmount = (quantity: string, rate: string): string =>
  money(D(quantity).times(D(rate)));

export interface TotalsLine {
  quantity: string;
  rate: string;
}

export type TotalsResult =
  | {
      ok: true;
      amounts: string[];
      subtotal: string;
      discount: string;
      vatAmount: string;
      total: string;
    }
  | { ok: false; field: 'discount' | 'vatPercent' | 'total'; message: string };

/**
 * Subtotal, discount, VAT and total from the lines. VAT is taken on subtotal − discount.
 * Always run on the server; the browser uses the same function only to preview.
 */
export function documentTotals(
  lines: TotalsLine[],
  discount: string,
  vatPercent: string | null,
): TotalsResult {
  const amounts = lines.map((l) => lineAmount(l.quantity, l.rate));
  const subtotal = amounts.reduce((a, v) => a.plus(v), new Decimal(0));
  const disc = D(discount);
  if (disc.isNegative() || disc.gt(subtotal))
    return { ok: false, field: 'discount', message: t.documents.errors.discountTooBig };
  const pct = vatPercent === null || vatPercent === '' ? null : D(vatPercent);
  if (pct && (pct.isNegative() || pct.gt(100)))
    return { ok: false, field: 'vatPercent', message: t.documents.errors.vatRange };
  const net = subtotal.minus(disc);
  const vat = pct ? new Decimal(money(net.times(pct).dividedBy(100))) : new Decimal(0);
  const total = net.plus(vat);
  if (subtotal.gt(MAX_MONEY) || total.gt(MAX_MONEY))
    return { ok: false, field: 'total', message: t.documents.errors.tooBig };
  return {
    ok: true,
    amounts,
    subtotal: money(subtotal),
    discount: money(disc),
    vatAmount: money(vat),
    total: money(total),
  };
}

const TRANSITIONS: Record<DocumentStatus, DocumentStatus[]> = {
  DRAFT: ['ISSUED'],
  ISSUED: ['SUPERSEDED', 'VOIDED'],
  SUPERSEDED: [],
  VOIDED: [],
};

export const canTransition = (from: DocumentStatus, to: DocumentStatus): boolean =>
  TRANSITIONS[from].includes(to);

export interface DocumentActions {
  edit: boolean;
  delete: boolean;
  issue: boolean;
  revise: boolean;
  void: boolean;
  convert: boolean;
}

/** What the admin may do with a document in this status (the service checks again). */
export function documentActions(status: DocumentStatus, type: DocumentType): DocumentActions {
  const draft = status === 'DRAFT';
  const issued = status === 'ISSUED';
  return {
    edit: draft,
    delete: draft,
    issue: draft,
    revise: issued,
    void: issued,
    convert: issued && type === 'QUOTATION',
  };
}

// ---------- View model shared by the screen and the PDF ----------

export interface DocumentViewInput {
  type: DocumentType;
  status: DocumentStatus;
  number: string | null;
  revision: number;
  title: string;
  issueDate: string | null;
  validUntil: string | null;
  dueDate: string | null;
  toBlock: string;
  scope: string | null;
  notes: string | null;
  terms: string | null;
  lines: {
    description: string;
    quantity: string;
    unit: string | null;
    rate: string;
    amount: string;
  }[];
  subtotal: string;
  discount: string;
  vatPercent: string | null;
  vatAmount: string;
  total: string;
  /** Live site figures (invoices with a site only). */
  site: { received: string; outstanding: string } | null;
  /** YYYY-MM-DD the site figures are as at. */
  asAt: string;
}

export type Watermark = 'DRAFT' | 'VOID' | 'SUPERSEDED';

export interface DocumentView {
  ref: string;
  typeLabel: string;
  watermark: Watermark | null;
  title: string;
  issueDate: string;
  validUntil: string;
  dueDate: string;
  toBlock: string;
  scope: string | null;
  notes: string | null;
  terms: string | null;
  lines: {
    description: string;
    quantity: string;
    unit: string;
    rate: string;
    amount: string;
    /** "2,400 sq ft × 1,450.00", or "-" for a lump sum (PDF column "Quantity & rate"). */
    qtyRate: string;
    /** The amount without "Rs", for a column headed "Amount (LKR)". */
    amountPlain: string;
  }[];
  totals: {
    subtotal: string;
    discount: string;
    hasDiscount: boolean;
    vatPercent: string | null;
    vatAmount: string;
    total: string;
    /** "LKR 225,000.00" for the PDF total bar. */
    totalLkr: string;
    /** Discount or VAT is printed, so the subtotal is shown above the total. */
    hasBreakdown: boolean;
  };
  siteFigures: { received: string; balance: string; asAt: string } | null;
}

const WATERMARKS: Partial<Record<DocumentStatus, Watermark>> = {
  DRAFT: 'DRAFT',
  VOIDED: 'VOID',
  SUPERSEDED: 'SUPERSEDED',
};

/** "Rs 1,450.00" → "1,450.00". */
const plainAmount = (v: string): string => formatLkr(v).replace(/^(-?)Rs /, '$1');

const groupQty = (q: string): string => {
  const [whole = '0', frac] = formatQty(q).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
};

/** A lump sum (one of nothing, or one "LS") prints as "-", as on the company's own quotations. */
function qtyRateText(quantity: string, unit: string | null, rate: string): string {
  const u = (unit ?? '').trim();
  if (D(quantity).eq(1) && (!u || u.toUpperCase() === 'LS')) return '-';
  return `${[groupQty(quantity), u].filter(Boolean).join(' ')} × ${plainAmount(money(D(rate)))}`;
}

export function documentView(input: DocumentViewInput): DocumentView {
  const showSite = input.type === 'INVOICE' && input.site;
  return {
    ref: documentRef(input.number, input.revision),
    typeLabel: t.documents.types[input.type],
    watermark: WATERMARKS[input.status] ?? null,
    title: input.title,
    issueDate: date(input.issueDate),
    validUntil: date(input.validUntil),
    dueDate: date(input.dueDate),
    toBlock: input.toBlock,
    scope: input.scope,
    notes: input.notes,
    terms: input.terms,
    lines: input.lines.map((l) => ({
      description: l.description,
      quantity: formatQty(l.quantity),
      unit: l.unit ?? '',
      rate: formatLkr(l.rate),
      amount: formatLkr(l.amount),
      qtyRate: qtyRateText(l.quantity, l.unit, l.rate),
      amountPlain: plainAmount(l.amount),
    })),
    totals: {
      subtotal: formatLkr(input.subtotal),
      discount: formatLkr(input.discount),
      hasDiscount: D(input.discount).gt(0),
      vatPercent: input.vatPercent === null ? null : D(input.vatPercent).toString(),
      vatAmount: formatLkr(input.vatAmount),
      total: formatLkr(input.total),
      totalLkr: `LKR ${plainAmount(input.total)}`,
      hasBreakdown: D(input.discount).gt(0) || input.vatPercent !== null,
    },
    siteFigures: showSite
      ? {
          received: formatLkr(input.site!.received),
          balance: formatLkr(input.site!.outstanding),
          asAt: date(input.asAt),
        }
      : null,
  };
}

/** The letterhead printed on a document. Issued documents keep their own copy of it. */
export interface Letterhead {
  name: string;
  addressLine: string | null;
  phones: string[];
  email: string | null;
  website: string | null;
  vatNo: string | null;
  bankDetails: string | null;
  footer: string | null;
}

/** The "To" text for a client: name, then address and city. */
export function clientToBlock(c: {
  name: string;
  addressLine: string | null;
  city: string | null;
}): string {
  return [c.name, c.addressLine, c.city].filter(Boolean).join('\n');
}

/** A safe file name for a download: "QUO-0001-Rev-2.pdf", or "DRAFT-<id>.pdf" before a number. */
export function documentFileName(number: string | null, revision: number, id: string): string {
  const ref = documentRef(number, revision);
  return `${ref ? ref.replace(/\s+/g, '-') : `DRAFT-${id.slice(0, 8)}`}.pdf`;
}

const NUMBER_RE = /^\d+(\.\d+)?$/;
const orZero = (v: string | null | undefined): string =>
  v && NUMBER_RE.test(v.trim()) ? v.trim() : '0';

/**
 * Totals for the form while it is being typed: half-typed numbers count as zero, so the screen
 * never shows an error for "2." Same function the server uses, so the figures match.
 */
export function previewTotals(
  lines: { quantity?: string; rate?: string }[],
  discount: string | undefined,
  vatPercent: string | undefined,
): TotalsResult {
  return documentTotals(
    lines.map((l) => ({ quantity: orZero(l.quantity), rate: orZero(l.rate) })),
    orZero(discount),
    vatPercent && NUMBER_RE.test(vatPercent.trim()) ? vatPercent.trim() : null,
  );
}
