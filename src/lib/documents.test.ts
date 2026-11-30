import { describe, expect, it } from 'vitest';
import {
  canTransition,
  documentActions,
  documentRef,
  documentTotals,
  documentView,
  formatDocumentNo,
  lineAmount,
  previewTotals,
  revisionLabel,
  type DocumentViewInput,
} from './documents';

describe('lineAmount', () => {
  it('rounds half up to 2 dp', () => {
    expect(lineAmount('1.333', '10.00')).toBe('13.33');
    expect(lineAmount('1.125', '1.00')).toBe('1.13');
    expect(lineAmount('2.5', '18500.50')).toBe('46251.25');
    expect(lineAmount('3', '333.33')).toBe('999.99');
  });
});

describe('documentTotals', () => {
  const lines = [
    { quantity: '2.5', rate: '1000.00' },
    { quantity: '3', rate: '333.33' },
  ];

  it('adds rounded line amounts; no lines is 0.00', () => {
    const r = documentTotals(lines, '0.00', null);
    expect(r).toMatchObject({ ok: true, subtotal: '3499.99', vatAmount: '0.00', total: '3499.99' });
    if (r.ok) expect(r.amounts).toEqual(['2500.00', '999.99']);
    expect(documentTotals([], '0.00', null)).toMatchObject({ ok: true, subtotal: '0.00' });
  });

  it('accepts a discount equal to the subtotal and refuses one cent more', () => {
    expect(documentTotals(lines, '3499.99', null)).toMatchObject({ ok: true, total: '0.00' });
    expect(documentTotals(lines, '3500.00', null)).toMatchObject({ ok: false, field: 'discount' });
    expect(documentTotals(lines, '-1.00', null)).toMatchObject({ ok: false, field: 'discount' });
  });

  it('takes VAT on subtotal minus discount, half up', () => {
    const a = documentTotals([{ quantity: '1', rate: '10000.00' }], '1000.00', '15.5');
    expect(a).toMatchObject({ ok: true, vatAmount: '1395.00', total: '10395.00' });
    const b = documentTotals([{ quantity: '1', rate: '2999.99' }], '0.00', '18');
    expect(b).toMatchObject({ ok: true, vatAmount: '540.00' });
    const c = documentTotals(lines, '500.00', '18');
    expect(c).toMatchObject({ ok: true, vatAmount: '540.00', total: '3539.99' });
    expect(documentTotals(lines, '0.00', null)).toMatchObject({ vatAmount: '0.00' });
    expect(documentTotals(lines, '0.00', '0')).toMatchObject({ vatAmount: '0.00' });
    expect(documentTotals([{ quantity: '1', rate: '100.00' }], '0.00', '100')).toMatchObject({
      vatAmount: '100.00',
      total: '200.00',
    });
  });

  it('refuses a VAT percent outside 0 to 100', () => {
    expect(documentTotals(lines, '0.00', '100.01')).toMatchObject({
      ok: false,
      field: 'vatPercent',
    });
    expect(documentTotals(lines, '0.00', '-1')).toMatchObject({ ok: false, field: 'vatPercent' });
  });

  it('refuses a total above 999999999999.99', () => {
    const big = [{ quantity: '999999999', rate: '9999999999.00' }];
    expect(documentTotals(big, '0.00', null)).toMatchObject({ ok: false, field: 'total' });
    const ok = [{ quantity: '1', rate: '9999999999.00' }];
    expect(documentTotals(ok, '0.00', null)).toMatchObject({ ok: true });
  });
});

describe('numbers and labels', () => {
  it('formats document numbers per type', () => {
    expect(formatDocumentNo('PROPOSAL', 1)).toBe('PRO-0001');
    expect(formatDocumentNo('QUOTATION', 12345)).toBe('QUO-12345');
    expect(formatDocumentNo('INVOICE', 7)).toBe('INV-0007');
  });

  it('labels revisions; revision 1 has no label', () => {
    expect(revisionLabel(1)).toBe('');
    expect(revisionLabel(2)).toBe('Rev 2');
    expect(documentRef('QUO-0001', 1)).toBe('QUO-0001');
    expect(documentRef('QUO-0001', 2)).toBe('QUO-0001 Rev 2');
    expect(documentRef(null, 1)).toBe('');
  });
});

describe('status rules', () => {
  const all = ['DRAFT', 'ISSUED', 'SUPERSEDED', 'VOIDED'] as const;

  it('allows only DRAFT to ISSUED, ISSUED to SUPERSEDED or VOIDED', () => {
    const allowed = ['DRAFT>ISSUED', 'ISSUED>SUPERSEDED', 'ISSUED>VOIDED'];
    for (const from of all)
      for (const to of all)
        expect(canTransition(from, to), `${from}>${to}`).toBe(allowed.includes(`${from}>${to}`));
  });

  it('offers actions by status and type', () => {
    expect(documentActions('DRAFT', 'QUOTATION')).toEqual({
      edit: true,
      delete: true,
      issue: true,
      revise: false,
      void: false,
      convert: false,
    });
    expect(documentActions('ISSUED', 'QUOTATION')).toMatchObject({
      edit: false,
      delete: false,
      issue: false,
      revise: true,
      void: true,
      convert: true,
    });
    expect(documentActions('ISSUED', 'INVOICE').convert).toBe(false);
    expect(documentActions('ISSUED', 'PROPOSAL').convert).toBe(false);
    for (const s of ['SUPERSEDED', 'VOIDED'] as const)
      expect(documentActions(s, 'QUOTATION')).toEqual({
        edit: false,
        delete: false,
        issue: false,
        revise: false,
        void: false,
        convert: false,
      });
  });
});

describe('documentView', () => {
  const base: DocumentViewInput = {
    type: 'INVOICE',
    status: 'ISSUED',
    number: 'INV-0003',
    revision: 2,
    title: 'Stage 2 bill',
    issueDate: '2026-11-05',
    validUntil: null,
    dueDate: '2026-11-20',
    toBlock: 'Mr A\nColombo',
    scope: null,
    notes: null,
    terms: null,
    lines: [
      { description: 'Slab', quantity: '2.500', unit: 'sq ft', rate: '1000.00', amount: '2500.00' },
    ],
    subtotal: '2500.00',
    discount: '500.00',
    vatPercent: '18.00',
    vatAmount: '360.00',
    total: '2360.00',
    site: { received: '300000.00', outstanding: '700000.00' },
    asAt: '2026-11-28',
  };

  it('picks the watermark from the status', () => {
    expect(documentView({ ...base, status: 'DRAFT' }).watermark).toBe('DRAFT');
    expect(documentView({ ...base, status: 'VOIDED' }).watermark).toBe('VOID');
    expect(documentView({ ...base, status: 'SUPERSEDED' }).watermark).toBe('SUPERSEDED');
    expect(documentView(base).watermark).toBeNull();
  });

  it('formats money as LKR and dates as DD/MM/YYYY', () => {
    const v = documentView(base);
    expect(v.ref).toBe('INV-0003 Rev 2');
    expect(v.issueDate).toBe('05/11/2026');
    expect(v.dueDate).toBe('20/11/2026');
    expect(v.totals.subtotal).toBe('Rs 2,500.00');
    expect(v.totals.discount).toBe('Rs 500.00');
    expect(v.totals.vatAmount).toBe('Rs 360.00');
    expect(v.totals.vatPercent).toBe('18');
    expect(v.totals.total).toBe('Rs 2,360.00');
    expect(v.lines[0]).toMatchObject({
      quantity: '2.5',
      rate: 'Rs 1,000.00',
      amount: 'Rs 2,500.00',
    });
  });

  it('prints quantity and rate, or "-" for a lump sum, and plain amounts for the PDF table', () => {
    const v = documentView({
      ...base,
      lines: [
        {
          description: 'Slab',
          quantity: '2400',
          unit: 'sq ft',
          rate: '1450',
          amount: '3480000.00',
        },
        { description: 'RCC', quantity: '1', unit: '', rate: '120000', amount: '120000.00' },
        { description: 'Roof', quantity: '1.000', unit: 'ls', rate: '5200', amount: '5200.00' },
        { description: 'Gate', quantity: '1', unit: 'nos', rate: '145000', amount: '145000.00' },
        { description: 'Pipe', quantity: '3', unit: '', rate: '-5', amount: '-15.00' },
      ],
    });
    expect(v.lines.map((l) => l.qtyRate)).toEqual([
      '2,400 sq ft × 1,450.00',
      '-',
      '-',
      '1 nos × 145,000.00',
      '3 × -5.00',
    ]);
    expect(v.lines[0]!.amountPlain).toBe('3,480,000.00');
    expect(v.lines[4]!.amountPlain).toBe('-15.00');
    expect(v.totals.totalLkr).toBe('LKR 2,360.00');
    expect(v.totals.hasBreakdown).toBe(true);
    expect(documentView({ ...base, discount: '0.00', vatPercent: null }).totals.hasBreakdown).toBe(
      false,
    );
    // VAT alone (no discount) still prints the subtotal and VAT rows; so does a discount alone.
    expect(documentView({ ...base, discount: '0.00' }).totals.hasBreakdown).toBe(true);
    expect(documentView({ ...base, vatPercent: null }).totals.hasBreakdown).toBe(true);
  });

  it('shows received and balance only for an invoice with site figures', () => {
    expect(documentView(base).siteFigures).toEqual({
      received: 'Rs 300,000.00',
      balance: 'Rs 700,000.00',
      asAt: '28/11/2026',
    });
    expect(documentView({ ...base, site: null }).siteFigures).toBeNull();
    expect(documentView({ ...base, type: 'QUOTATION' }).siteFigures).toBeNull();
  });

  it('gives a draft with no number a blank ref and no VAT line when none', () => {
    const v = documentView({
      ...base,
      status: 'DRAFT',
      number: null,
      revision: 1,
      vatPercent: null,
      vatAmount: '0.00',
    });
    expect(v.ref).toBe('');
    expect(v.totals.vatPercent).toBeNull();
  });
});

describe('previewTotals', () => {
  it('counts half-typed numbers as zero and matches documentTotals', () => {
    const lines = [
      { quantity: '2.', rate: '100' },
      { quantity: '', rate: 'abc' },
      { quantity: '1.5', rate: '1000' },
    ];
    const r = previewTotals(lines, '', '18');
    expect(r).toMatchObject({
      ok: true,
      subtotal: '1500.00',
      vatAmount: '270.00',
      total: '1770.00',
    });
    expect(previewTotals([{ quantity: '2', rate: '10' }], '', '')).toEqual(
      documentTotals([{ quantity: '2', rate: '10' }], '0', null),
    );
    expect(previewTotals([{ quantity: '1', rate: '10' }], '11', '')).toMatchObject({
      ok: false,
      field: 'discount',
    });
  });
});
