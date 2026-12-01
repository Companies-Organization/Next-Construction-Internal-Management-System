import { describe, expect, it } from 'vitest';
import {
  createMachineSchema,
  maintenanceSchema,
  moveMachineSchema,
  statusChangeSchema,
  type CreateMachineInput,
} from './machine';

const ID = '11111111-1111-4111-8111-111111111111';
const base: CreateMachineInput = {
  name: 'Concrete mixer',
  categoryId: ID,
  brand: 'Honda',
  model: '',
  serialNo: '',
  registrationNo: '',
  purchaseDate: '2025-03-01',
  purchasePrice: '450000',
  purchasedFrom: '',
  purchaseLocation: '',
  warrantyUntil: '',
  meterUnit: 'HOURS',
  meterReading: '120.5',
  conditionNotes: '',
  photoFileIds: [],
  notes: '',
  status: 'WORKING',
  locationType: 'STORE',
  siteId: '',
  startDate: '2025-03-01',
};
const issues = (r: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => (r.success ? '' : r.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('|'));

describe('createMachineSchema', () => {
  it('accepts a machine in the store and normalises values', () => {
    const out = createMachineSchema.parse({ ...base, registrationNo: 'cab - 1234' });
    expect(out).toMatchObject({
      purchasePrice: '450000.00',
      registrationNo: 'CAB1234',
      siteId: null,
      meterReading: '120.5',
    });
  });
  it('needs a site when the machine starts at a site', () => {
    expect(issues(createMachineSchema.safeParse({ ...base, locationType: 'SITE' }))).toMatch(
      /siteId: Choose the site/,
    );
  });
  it('drops a meter reading when there is no meter', () => {
    expect(issues(createMachineSchema.safeParse({ ...base, meterUnit: 'NONE' }))).toMatch(
      /meterReading/,
    );
  });
  it('rejects future and inconsistent dates', () => {
    const r = issues(
      createMachineSchema.safeParse({
        ...base,
        purchaseDate: '2999-01-01',
        warrantyUntil: '2024-01-01',
      }),
    );
    expect(r).toMatch(/purchaseDate: Cannot be in the future/);
  });
});

describe('moveMachineSchema', () => {
  it('requires a site for site moves and clears it for store moves', () => {
    expect(
      issues(
        moveMachineSchema.safeParse({
          machineId: ID,
          toType: 'SITE',
          toSiteId: '',
          movedOn: '2026-01-01',
        }),
      ),
    ).toMatch(/toSiteId/);
    expect(
      moveMachineSchema.parse({
        machineId: ID,
        toType: 'STORE',
        toSiteId: ID,
        movedOn: '2026-01-01',
      }).toSiteId,
    ).toBeNull();
  });
});

describe('maintenanceSchema', () => {
  it('keeps the chosen site and treats an empty choice as no site', () => {
    const base = {
      machineId: ID,
      date: '2026-01-01',
      type: 'REPAIR',
      description: 'Drum gear',
      cost: '100',
    };
    expect(maintenanceSchema.parse({ ...base, siteId: ID }).siteId).toBe(ID);
    expect(maintenanceSchema.parse({ ...base, siteId: '' }).siteId).toBeNull();
    expect(maintenanceSchema.parse(base).siteId).toBeNull();
    expect(maintenanceSchema.safeParse({ ...base, siteId: 'nope' }).success).toBe(false);
  });

  it('defaults an empty cost to zero and checks the next service', () => {
    const ok = maintenanceSchema.parse({
      machineId: ID,
      date: '2026-01-01',
      type: 'SERVICE',
      description: 'Oil change',
      cost: '',
    });
    expect(ok.cost).toBe('0.00');
    const bad = maintenanceSchema.safeParse({
      machineId: ID,
      date: '2026-01-01',
      type: 'SERVICE',
      description: 'Oil',
      cost: '1500',
      meterReading: '500',
      nextServiceMeter: '400',
      nextServiceDate: '2025-12-01',
    });
    expect(issues(bad)).toMatch(/nextServiceDate.*\|nextServiceMeter/);
  });
});

describe('statusChangeSchema', () => {
  it('needs a reason and last-seen details for Missing', () => {
    const r = issues(
      statusChangeSchema.safeParse({ machineId: ID, toStatus: 'MISSING', date: '2026-01-01' }),
    );
    expect(r).toMatch(/reason/);
    expect(r).toMatch(/lastSeen/);
  });
  it('allows going back to Working without a reason', () => {
    expect(
      statusChangeSchema.safeParse({ machineId: ID, toStatus: 'WORKING', date: '2026-01-01' })
        .success,
    ).toBe(true);
  });
});

describe('machine purchase charge to a site', () => {
  const SITE = '22222222-2222-4222-8222-222222222222';
  it('ticked without site → chargeSiteId error; without price or 0 → purchasePrice error; unticked → null', () => {
    expect(issues(createMachineSchema.safeParse({ ...base, chargeToSite: true }))).toMatch(
      /chargeSiteId: Choose the site/,
    );
    expect(
      issues(
        createMachineSchema.safeParse({
          ...base,
          chargeToSite: true,
          chargeSiteId: SITE,
          purchasePrice: '',
        }),
      ),
    ).toMatch(/purchasePrice: /);
    expect(
      issues(
        createMachineSchema.safeParse({
          ...base,
          chargeToSite: true,
          chargeSiteId: SITE,
          purchasePrice: '0',
        }),
      ),
    ).toMatch(/purchasePrice: /);
    const ok = createMachineSchema.parse({ ...base, chargeToSite: true, chargeSiteId: SITE });
    expect(ok.chargeSiteId).toBe(SITE);
    const off = createMachineSchema.parse({ ...base, chargeToSite: false, chargeSiteId: SITE });
    expect(off.chargeSiteId).toBeNull();
    expect(createMachineSchema.parse(base).chargeSiteId).toBeNull();
  });
});
