import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  approvePaymentRequestSchema,
  rejectPaymentRequestSchema,
  submitPaymentRequestSchema,
} from './payment-request';

const id = '11111111-1111-4111-8111-111111111111';
const slip = '22222222-2222-4222-8222-222222222222';
const valid = {
  siteId: id,
  target: '',
  paymentDate: '2026-11-20',
  amount: '25000',
  method: 'BANK_TRANSFER',
  referenceNo: 'TXN 123',
  note: '',
  slipFileId: slip,
};
const issue = (input: unknown) => {
  const r = submitPaymentRequestSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

afterEach(() => vi.useRealTimers());

describe('submitPaymentRequestSchema', () => {
  it('accepts a normal request and keeps money as a 2-place string', () => {
    const r = submitPaymentRequestSchema.parse(valid);
    expect(r.amount).toBe('25000.00');
    expect(r.stageId).toBeNull();
    expect(r.variationId).toBeNull();
    expect(r.note).toBeNull();
  });
  it('needs an amount above zero with at most 2 decimals', () => {
    expect(issue({ ...valid, amount: '0' })).toContain('amount');
    expect(issue({ ...valid, amount: '0.00' })).toContain('amount');
    expect(issue({ ...valid, amount: '' })).toContain('amount');
    expect(issue({ ...valid, amount: '-5' })).toContain('amount');
    expect(issue({ ...valid, amount: '10.123' })).toContain('amount');
    expect(issue({ ...valid, amount: '10.5' })).toEqual([]);
  });
  it('needs the slip', () => {
    expect(issue({ ...valid, slipFileId: null })).toContain('slipFileId');
    expect(issue({ ...valid, slipFileId: '' })).toContain('slipFileId');
    expect(issue({ ...valid, slipFileId: 'abc' })).toContain('slipFileId');
  });
  it('refuses a date after today in Colombo, accepts today', () => {
    // 29 Nov 01:30 in Colombo is still 28 Nov in UTC.
    vi.useFakeTimers({ now: new Date('2026-11-28T20:00:00Z') });
    expect(issue({ ...valid, paymentDate: '2026-11-29' })).toEqual([]);
    expect(issue({ ...valid, paymentDate: '2026-11-30' })).toContain('paymentDate');
  });
  it('turns the target into a stage or extra-work id', () => {
    const r1 = submitPaymentRequestSchema.parse({ ...valid, target: `stage:${id}` });
    expect(r1.stageId).toBe(id);
    expect(r1.variationId).toBeNull();
    const r2 = submitPaymentRequestSchema.parse({ ...valid, target: `variation:${id}` });
    expect(r2.variationId).toBe(id);
    expect(issue({ ...valid, target: 'site:xyz' })).toContain('target');
  });
  it('limits reference and note length', () => {
    expect(issue({ ...valid, referenceNo: 'x'.repeat(61) })).toContain('referenceNo');
    expect(issue({ ...valid, note: 'x'.repeat(501) })).toContain('note');
  });
});

describe('cheque requests', () => {
  const cheque = { ...valid, method: 'CHEQUE' };
  it('need the cheque number, bank and date', () => {
    expect(issue(cheque).sort()).toEqual(['chequeBank', 'chequeDate', 'chequeNo']);
    const ok = submitPaymentRequestSchema.parse({
      ...cheque,
      chequeNo: '000123',
      chequeBank: 'BOC',
      chequeDate: '2026-11-20',
    });
    expect(ok).toMatchObject({ chequeNo: '000123', chequeBank: 'BOC', chequeDate: '2026-11-20' });
  });
  it('drop cheque fields for other methods', () => {
    const r = submitPaymentRequestSchema.parse({ ...valid, chequeNo: '1', chequeBank: 'x' });
    expect(r.chequeNo).toBeNull();
    expect(r.chequeBank).toBeNull();
  });
});

describe('rejectPaymentRequestSchema', () => {
  it('needs a reason of 3 to 300 characters', () => {
    expect(rejectPaymentRequestSchema.safeParse({ id, reason: '' }).success).toBe(false);
    expect(rejectPaymentRequestSchema.safeParse({ id, reason: '  ab ' }).success).toBe(false);
    expect(rejectPaymentRequestSchema.safeParse({ id, reason: 'abc' }).success).toBe(true);
    expect(rejectPaymentRequestSchema.safeParse({ id, reason: 'x'.repeat(300) }).success).toBe(
      true,
    );
    expect(rejectPaymentRequestSchema.safeParse({ id, reason: 'x'.repeat(301) }).success).toBe(
      false,
    );
  });
});

describe('approvePaymentRequestSchema', () => {
  it('takes the confirmed stage or extra work (or none)', () => {
    expect(approvePaymentRequestSchema.parse({ id, target: '' }).stageId).toBeNull();
    expect(approvePaymentRequestSchema.parse({ id, target: `stage:${id}` }).stageId).toBe(id);
    expect(approvePaymentRequestSchema.parse({ id, target: `variation:${id}` }).variationId).toBe(
      id,
    );
    expect(approvePaymentRequestSchema.safeParse({ id, target: 'nope' }).success).toBe(false);
  });
});
