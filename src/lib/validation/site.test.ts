import { describe, expect, it } from 'vitest';
import {
  normalizeMapUrl,
  paymentPlanSchema,
  paymentSchema,
  siteSchema,
  type PaymentInput,
  type SiteInput,
} from './site';

const ID = '11111111-1111-4111-8111-111111111111';

const site: SiteInput = {
  name: 'Perera residence',
  clientId: ID,
  workTypeId: ID,
  contractTypeId: ID,
  status: 'NOT_STARTED',
  supervisorId: '',
  addressLine: 'No. 3, Hill Street',
  city: 'Kandy',
  district: 'Kandy',
  province: 'Central',
  mapUrl: '',
  startDate: '',
  expectedEndDate: '',
  actualEndDate: '',
  contractValue: '12500000',
  budget: '',
  description: '',
  photoFileIds: [],
};

const errs = (input: SiteInput) => {
  const r = siteSchema.safeParse(input);
  return r.success ? '' : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('|');
};

describe('normalizeMapUrl', () => {
  it('accepts Google Maps links and coordinates', () => {
    expect(normalizeMapUrl('https://maps.app.goo.gl/abc123')).toBe(
      'https://maps.app.goo.gl/abc123',
    );
    expect(normalizeMapUrl('https://www.google.com/maps/place/Kandy/@7.29,80.63,13z')).toMatch(
      /^https:\/\/www\.google\.com\/maps\/place/,
    );
    expect(normalizeMapUrl('7.2906, 80.6337')).toBe('https://www.google.com/maps?q=7.2906,80.6337');
  });
  it('rejects other links and bad coordinates', () => {
    expect(normalizeMapUrl('https://evil.example.com/maps')).toBeNull();
    expect(normalizeMapUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeMapUrl('https://www.google.com/search?q=x')).toBeNull();
    expect(normalizeMapUrl('95, 80')).toBeNull();
  });
});

describe('siteSchema', () => {
  it('accepts a new site and stores money with 2 decimals', () => {
    const out = siteSchema.parse(site);
    expect(out.contractValue).toBe('12500000.00');
    expect(out.supervisorId).toBeNull();
  });
  it('needs dates that make sense for the status', () => {
    expect(errs({ ...site, status: 'IN_PROGRESS' })).toMatch(/startDate/);
    expect(errs({ ...site, status: 'COMPLETED', startDate: '2026-01-01' })).toMatch(
      /actualEndDate/,
    );
    expect(errs({ ...site, startDate: '2026-05-01', expectedEndDate: '2026-04-01' })).toMatch(
      /expectedEndDate: Cannot be before/,
    );
  });
  it('checks the district and contract value', () => {
    expect(errs({ ...site, district: 'Galle' })).toMatch(/Galle is not in Central/);
    expect(errs({ ...site, contractValue: '0' })).toMatch(/contractValue/);
  });
});

describe('paymentPlanSchema', () => {
  it('validates each stage by its basis', () => {
    const r = paymentPlanSchema.safeParse({
      siteId: ID,
      stages: [
        { name: 'Advance', basis: 'PERCENT', percent: '130', amount: '' },
        { name: 'Roof', basis: 'FIXED', percent: '', amount: 'abc' },
      ],
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      const paths = r.error.issues.map((i) => i.path.join('.'));
      expect(paths).toEqual(['stages.0.percent', 'stages.1.amount']);
    }
  });
});

describe('paymentSchema', () => {
  const pay: PaymentInput = {
    siteId: ID,
    target: `stage:${ID}`,
    paymentDate: '2026-01-10',
    amount: '250000',
    method: 'CHEQUE',
    referenceNo: 'IGNORED',
    chequeNo: '000123',
    chequeBank: 'BOC',
    chequeDate: '2026-01-10',
    slipFileId: null,
    notes: '',
  };
  it('splits the target and keeps only fields for the method', () => {
    const out = paymentSchema.parse(pay);
    expect(out).toMatchObject({
      stageId: ID,
      variationId: null,
      referenceNo: null,
      chequeNo: '000123',
      amount: '250000.00',
    });
  });
  it('needs cheque details for cheques and refuses future dates', () => {
    const r = paymentSchema.safeParse({ ...pay, chequeNo: '', paymentDate: '2999-01-01' });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues.map((i) => i.path[0])).toEqual(
        expect.arrayContaining(['chequeNo', 'paymentDate']),
      );
  });
});
