import { describe, expect, it } from 'vitest';
import { employeeSchema, type EmployeeInput } from './employee';

const TYPE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const valid: EmployeeInput = {
  firstName: 'Kamal',
  lastName: 'Perera',
  nameWithInitials: '',
  callingName: '',
  nic: '853400937v',
  primaryTypeId: TYPE,
  skillIds: [TYPE, OTHER],
  skillLevel: 'SKILLED',
  employmentType: 'DAILY_WAGE',
  payRate: '3500',
  otHourlyRate: '',
  joinDate: '2026-01-05',
  leftDate: '',
  status: 'ACTIVE',
  doNotRehire: false,
  doNotRehireReason: '',
  phones: [
    { number: '077 123 4567', label: 'MOBILE', isPrimary: false },
    { number: '0112345678', label: 'HOME', isPrimary: false },
  ],
  addressLine: 'No. 12, Temple Road',
  city: 'Maharagama',
  district: 'Colombo',
  province: 'Western',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContactRelationship: '',
  bankName: '',
  bankBranch: '',
  bankAccountNo: '',
  photoFileId: null,
  nicFrontFileId: null,
  nicBackFileId: null,
  notes: '',
};

const errorsOf = (input: Partial<EmployeeInput>) => {
  const r = employeeSchema.safeParse({ ...valid, ...input });
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('employeeSchema', () => {
  it('accepts a valid employee and normalises it', () => {
    const out = employeeSchema.parse(valid);
    expect(out.nic).toBe('853400937V');
    expect(out.phones.map((p) => p.number)).toEqual(['+94771234567', '+94112345678']);
    // Exactly one main number: the first one when none was chosen.
    expect(out.phones.map((p) => p.isPrimary)).toEqual([true, false]);
    // The main type is not repeated as an extra skill.
    expect(out.skillIds).toEqual([OTHER]);
    expect(out.nameWithInitials).toBeNull();
  });

  it('rejects a bad NIC, under-18s, and duplicate phones', () => {
    expect(errorsOf({ nic: '1234' }).join()).toMatch(/^nic:/);
    expect(errorsOf({ nic: '201001001234' }).join()).toMatch(/at least 18/);
    expect(
      errorsOf({
        phones: [
          { number: '0771234567', label: 'MOBILE', isPrimary: true },
          { number: '+94 77 123 4567', label: 'WHATSAPP', isPrimary: false },
        ],
      }).join(),
    ).toMatch(/listed twice/);
  });

  it('checks the district belongs to the province', () => {
    expect(errorsOf({ district: 'Kandy', province: 'Western' }).join()).toMatch(
      /Kandy is not in Western/,
    );
  });

  it('needs a left date for "Left" and a reason for "Do not rehire"', () => {
    expect(errorsOf({ status: 'LEFT' }).join()).toMatch(/leftDate/);
    expect(errorsOf({ leftDate: '2025-01-01' }).join()).toMatch(/before the join date/);
    expect(errorsOf({ doNotRehire: true }).join()).toMatch(/doNotRehireReason/);
  });

  it('validates names, pay and bank details', () => {
    expect(errorsOf({ firstName: 'K4mal' }).join()).toMatch(/letters only/);
    expect(errorsOf({ firstName: 'කමල්' })).toEqual([]);
    expect(errorsOf({ payRate: '0' }).join()).toMatch(/pay rate/);
    expect(errorsOf({ payRate: '3500.555' }).join()).toMatch(/payRate/);
    expect(errorsOf({ bankName: 'BOC' }).join()).toMatch(/bankAccountNo/);
  });
});

describe('money normalisation', () => {
  it('stores amounts with two decimals', () => {
    expect(employeeSchema.parse({ ...valid, payRate: '4000' }).payRate).toBe('4000.00');
    expect(employeeSchema.parse({ ...valid, payRate: '0350.5' }).payRate).toBe('350.50');
    expect(employeeSchema.parse({ ...valid, otHourlyRate: '' }).otHourlyRate).toBeNull();
  });
});
