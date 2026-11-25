import { describe, expect, it } from 'vitest';
import { clientSchema, type ClientInput } from './client';

const local: ClientInput = {
  clientType: 'INDIVIDUAL',
  companyName: '',
  businessRegNo: '',
  firstName: 'Nimal',
  lastName: 'Silva',
  contactDesignation: '',
  origin: 'LOCAL',
  countryCode: 'LK',
  nic: '853400937v',
  passportNo: '',
  phones: [{ number: '0771234567', label: 'MOBILE', isPrimary: true }],
  emails: [{ value: ' Nimal@Example.com ' }, { value: '' }],
  addressLine: 'No. 45, Lake Road',
  city: 'Nugegoda',
  district: 'Colombo',
  province: 'Western',
  status: 'ACTIVE',
  notes: '',
};

const foreign: ClientInput = {
  ...local,
  origin: 'FOREIGN',
  countryCode: 'GB',
  nic: '',
  passportNo: 'ab 1234567',
  phones: [{ number: '+44 20 7946 0958', label: 'MOBILE', isPrimary: true }],
  addressLine: '10 Downing Street, London',
  city: 'London',
  district: '',
  province: '',
};

const errorsOf = (input: ClientInput) => {
  const r = clientSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('clientSchema – local', () => {
  it('accepts and normalises a local individual', () => {
    const out = clientSchema.parse(local);
    expect(out).toMatchObject({
      nic: '853400937V',
      countryCode: 'LK',
      passportNo: null,
      companyName: null,
    });
    expect(out.emails).toEqual(['nimal@example.com']);
    expect(out.phones[0]?.number).toBe('+94771234567');
  });

  it('requires NIC, province, district and city for local individuals', () => {
    const errs = errorsOf({ ...local, nic: '', district: '', province: '', city: '' }).join('|');
    expect(errs).toMatch(/nic:/);
    expect(errs).toMatch(/province:/);
    expect(errs).toMatch(/district:/);
    expect(errs).toMatch(/city:/);
  });

  it('rejects an invalid NIC and a district outside the province', () => {
    expect(errorsOf({ ...local, nic: '12345' }).join()).toMatch(/valid NIC/);
    expect(errorsOf({ ...local, district: 'Galle' }).join()).toMatch(/Galle is not in Western/);
  });

  it('forces Sri Lanka as the country and drops any passport for local clients', () => {
    const out = clientSchema.parse({ ...local, countryCode: 'GB', passportNo: 'X12345' });
    expect(out.countryCode).toBe('LK');
    expect(out.passportNo).toBeNull();
  });
});

describe('clientSchema – foreign', () => {
  it('accepts a foreign individual and drops Sri Lankan address parts', () => {
    const out = clientSchema.parse({
      ...foreign,
      nic: '853400937V',
      district: 'Colombo',
      province: 'Western',
    });
    expect(out).toMatchObject({
      passportNo: 'AB1234567',
      nic: null,
      district: null,
      province: null,
      countryCode: 'GB',
    });
  });

  it('needs a passport and a non-Sri-Lankan country', () => {
    expect(errorsOf({ ...foreign, passportNo: '' }).join()).toMatch(/passportNo:/);
    expect(errorsOf({ ...foreign, countryCode: 'LK' }).join()).toMatch(/countryCode:/);
    expect(errorsOf({ ...foreign, passportNo: 'A-1' }).join()).toMatch(/Letters and numbers only/);
  });
});

describe('clientSchema – companies and emails', () => {
  it('needs a company name; NIC is optional for local companies', () => {
    const company: ClientInput = { ...local, clientType: 'COMPANY', companyName: '', nic: '' };
    expect(errorsOf(company).join()).toMatch(/companyName:/);
    expect(errorsOf({ ...company, companyName: 'Lanka Holdings (Pvt) Ltd' })).toEqual([]);
  });

  it('clears company-only fields for individuals', () => {
    const out = clientSchema.parse({ ...local, companyName: 'Old Co', businessRegNo: 'PV 1' });
    expect(out.companyName).toBeNull();
    expect(out.businessRegNo).toBeNull();
  });

  it('rejects bad and duplicate emails', () => {
    expect(errorsOf({ ...local, emails: [{ value: 'not-an-email' }] }).join()).toMatch(
      /valid email/,
    );
    expect(
      errorsOf({ ...local, emails: [{ value: 'a@b.lk' }, { value: 'A@B.lk' }] }).join(),
    ).toMatch(/listed twice/);
  });
});
