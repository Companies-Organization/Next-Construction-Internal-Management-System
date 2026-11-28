/**
 * Demo data for trying the app: employees, clients, sites with payment plans and payments,
 * machines with movements and repairs, worker assignments and ~4 months of attendance,
 * weekly pay runs with payments and advances, suppliers with drivers, deliveries and
 * supplier payments. Everything goes through the app's own services, so every rule,
 * number sequence and history entry is real. Dates are relative to today.
 *
 *   npm run db:seed:demo            refuses if business data already exists
 *   npm run db:seed:demo -- --reset deletes ALL business data first (keeps users and lists)
 *
 * The same data comes out every time (fixed random seed). Run `npm run db:seed` first.
 */
import type { DataSource } from 'typeorm';
import { advanceSchema, createPayRunSchema } from '../src/lib/validation/payroll';
import { siteOnDate } from '../src/lib/machines';
import { assignSchema, attendanceSheetSchema } from '../src/lib/validation/attendance';
import { clientSchema } from '../src/lib/validation/client';
import { employeeSchema } from '../src/lib/validation/employee';
import {
  createMachineSchema,
  maintenanceSchema,
  moveMachineSchema,
  statusChangeSchema,
} from '../src/lib/validation/machine';
import {
  paymentPlanSchema,
  paymentSchema,
  siteSchema,
  variationSchema,
} from '../src/lib/validation/site';
import {
  deliverySchema,
  supplierPaymentSchema,
  supplierSchema,
} from '../src/lib/validation/supplier';
import * as clients from '../src/server/services/client.service';
import * as employees from '../src/server/services/employee.service';
import * as machines from '../src/server/services/machine.service';
import * as payroll from '../src/server/services/payroll.service';
import * as sites from '../src/server/services/site.service';
import * as suppliers from '../src/server/services/supplier.service';
import type { Actor } from '../src/server/services/types';
import * as workforce from '../src/server/services/workforce.service';
import { openDataSource } from './_db';

// ---------- Small helpers ----------

/** Deterministic random numbers (mulberry32), so the demo data is the same every run. */
let seed = 20261125;
function rand(): number {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const dayMs = 86_400_000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const ago = (n: number) => iso(new Date(toDate(TODAY).getTime() - n * dayMs));
const addDays = (d: string, n: number) => iso(new Date(toDate(d).getTime() + n * dayMs));
const weekday = (d: string) => toDate(d).getUTCDay(); // 0 = Sunday
/** Every working day (Mon–Sat) from `from` to `to`, both included. */
function workDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (weekday(d) !== 0) out.push(d);
  return out;
}
const minDate = (a: string, b: string) => (a < b ? a : b);
const maxDate = (a: string, b: string) => (a > b ? a : b);

/** A valid new-format NIC for someone born in `year`. */
function nicFor(year: number, female: boolean, serial: number): string {
  const day = between(70, 340) + (female ? 500 : 0);
  return `${year}${String(day).padStart(3, '0')}${String(serial).padStart(5, '0')}`;
}

let step = 0;
const log = (msg: string) => console.log(`${String(++step).padStart(2)}. ${msg}`);

async function idsByName(ds: DataSource, table: string): Promise<Map<string, string>> {
  const rows = (await ds.query(`SELECT id, name FROM ${table} WHERE "deletedAt" IS NULL`)) as {
    id: string;
    name: string;
  }[];
  return new Map(rows.map((r) => [r.name, r.id]));
}
function need(map: Map<string, string>, name: string, what: string): string {
  const id = map.get(name);
  if (!id) throw new Error(`Missing ${what} "${name}". Run "npm run db:seed" first.`);
  return id;
}

// ---------- Reset / guard ----------

const BUSINESS_TABLES = [
  'supplier_payment_allocations',
  'supplier_payments',
  'delivery_items',
  'deliveries',
  'supplier_drivers',
  'supplier_phones',
  'suppliers',
  'wage_payments',
  'pay_run_line_sites',
  'pay_run_lines',
  'pay_runs',
  'employee_advances',
  'attendance',
  'site_assignments',
  'machine_maintenance',
  'machine_status_events',
  'machine_movements',
  'machines',
  'client_payments',
  'site_payment_stages',
  'site_variations',
  'sites',
  'client_phones',
  'clients',
  'employee_skills',
  'employee_phones',
  'employees',
];
const SEQUENCES = [
  'employee_no_seq',
  'client_no_seq',
  'site_no_seq',
  'receipt_no_seq',
  'machine_no_seq',
  'pay_run_no_seq',
  'wage_payment_no_seq',
  'advance_no_seq',
  'supplier_no_seq',
  'delivery_no_seq',
  'supplier_payment_no_seq',
];

async function guardOrReset(ds: DataSource, reset: boolean): Promise<void> {
  const [{ n }] = (await ds.query(
    `SELECT ((SELECT count(*) FROM employees) + (SELECT count(*) FROM clients)
           + (SELECT count(*) FROM sites) + (SELECT count(*) FROM suppliers)
           + (SELECT count(*) FROM machines))::int AS n`,
  )) as [{ n: number }];
  if (n > 0 && !reset)
    throw new Error(
      'The database already has business data. Run with "-- --reset" to delete it all and start over.',
    );
  if (!reset) return;
  await ds.transaction(async (em) => {
    for (const table of BUSINESS_TABLES) await em.query(`DELETE FROM ${table}`);
    // History of the deleted records goes too; user and list history stays.
    await em.query(
      `DELETE FROM audit_logs WHERE "entityType" NOT IN
         ('User', 'EmployeeType', 'SiteWorkType', 'ContractType', 'MachineCategory', 'SupplierType', 'Material')`,
    );
    for (const s of SEQUENCES) await em.query(`SELECT setval('${s}', 1, false)`);
  });
  console.log('Deleted all business data.');
}

// ---------- Data ----------

const PLACES = [
  { city: 'Kandy', district: 'Kandy', province: 'Central' },
  { city: 'Peradeniya', district: 'Kandy', province: 'Central' },
  { city: 'Katugastota', district: 'Kandy', province: 'Central' },
  { city: 'Matale', district: 'Matale', province: 'Central' },
  { city: 'Kurunegala', district: 'Kurunegala', province: 'North Western' },
  { city: 'Gampaha', district: 'Gampaha', province: 'Western' },
  { city: 'Nugegoda', district: 'Colombo', province: 'Western' },
  { city: 'Galle', district: 'Galle', province: 'Southern' },
] as const;

const EMPLOYEES: {
  first: string;
  last: string;
  type: string;
  skill: 'SKILLED' | 'SEMI_SKILLED' | 'UNSKILLED';
  kind: 'DAILY_WAGE' | 'MONTHLY' | 'CONTRACT';
  rate: string;
  ot?: string;
  female?: boolean;
  left?: boolean;
}[] = [
  {
    first: 'Nuwan',
    last: 'Bandara',
    type: 'Site Supervisor',
    skill: 'SKILLED',
    kind: 'MONTHLY',
    rate: '145000',
  },
  {
    first: 'Chaminda',
    last: 'Rathnayake',
    type: 'Site Supervisor',
    skill: 'SKILLED',
    kind: 'MONTHLY',
    rate: '135000',
  },
  {
    first: 'Dilini',
    last: 'Wickramasinghe',
    type: 'Engineer',
    skill: 'SKILLED',
    kind: 'MONTHLY',
    rate: '210000',
    female: true,
  },
  {
    first: 'Kamal',
    last: 'Perera',
    type: 'Mason',
    skill: 'SKILLED',
    kind: 'DAILY_WAGE',
    rate: '4500',
  },
  {
    first: 'Sunil',
    last: 'Fernando',
    type: 'Mason',
    skill: 'SKILLED',
    kind: 'DAILY_WAGE',
    rate: '4500',
  },
  {
    first: 'Ajith',
    last: 'Kumara',
    type: 'Mason',
    skill: 'SEMI_SKILLED',
    kind: 'DAILY_WAGE',
    rate: '3800',
  },
  {
    first: 'Ruwan',
    last: 'Herath',
    type: 'Carpenter',
    skill: 'SKILLED',
    kind: 'DAILY_WAGE',
    rate: '4800',
  },
  {
    first: 'Lalith',
    last: 'Senanayake',
    type: 'Carpenter',
    skill: 'SEMI_SKILLED',
    kind: 'DAILY_WAGE',
    rate: '4000',
  },
  {
    first: 'Mahesh',
    last: 'Gunawardena',
    type: 'Steel Fixer',
    skill: 'SKILLED',
    kind: 'DAILY_WAGE',
    rate: '4600',
  },
  {
    first: 'Pradeep',
    last: 'Jayasuriya',
    type: 'Electrician',
    skill: 'SKILLED',
    kind: 'CONTRACT',
    rate: '6500',
    ot: '900',
  },
  {
    first: 'Asanka',
    last: 'Dissanayake',
    type: 'Plumber',
    skill: 'SKILLED',
    kind: 'CONTRACT',
    rate: '6000',
    ot: '850',
  },
  {
    first: 'Saman',
    last: 'Kumarasiri',
    type: 'Tile Layer',
    skill: 'SKILLED',
    kind: 'DAILY_WAGE',
    rate: '5000',
  },
  {
    first: 'Nimal',
    last: 'Weerasinghe',
    type: 'Painter',
    skill: 'SEMI_SKILLED',
    kind: 'DAILY_WAGE',
    rate: '3800',
  },
  {
    first: 'Gayan',
    last: 'Madushanka',
    type: 'Helper / Labourer',
    skill: 'UNSKILLED',
    kind: 'DAILY_WAGE',
    rate: '3000',
  },
  {
    first: 'Kasun',
    last: 'Lakmal',
    type: 'Helper / Labourer',
    skill: 'UNSKILLED',
    kind: 'DAILY_WAGE',
    rate: '3000',
  },
  {
    first: 'Tharindu',
    last: 'Silva',
    type: 'Helper / Labourer',
    skill: 'UNSKILLED',
    kind: 'DAILY_WAGE',
    rate: '3000',
  },
  {
    first: 'Roshan',
    last: 'Pathirana',
    type: 'Helper / Labourer',
    skill: 'UNSKILLED',
    kind: 'DAILY_WAGE',
    rate: '3200',
  },
  {
    first: 'Dinesh',
    last: 'Karunaratne',
    type: 'Helper / Labourer',
    skill: 'UNSKILLED',
    kind: 'DAILY_WAGE',
    rate: '3000',
  },
  {
    first: 'Sampath',
    last: 'Ekanayake',
    type: 'Machine Operator',
    skill: 'SKILLED',
    kind: 'DAILY_WAGE',
    rate: '5200',
  },
  {
    first: 'Upul',
    last: 'Samarasinghe',
    type: 'Driver',
    skill: 'SKILLED',
    kind: 'MONTHLY',
    rate: '85000',
  },
  {
    first: 'Ishara',
    last: 'Abeysekara',
    type: 'Office Staff',
    skill: 'SKILLED',
    kind: 'MONTHLY',
    rate: '75000',
    female: true,
  },
  {
    first: 'Janaka',
    last: 'Mendis',
    type: 'Mason',
    skill: 'SEMI_SKILLED',
    kind: 'DAILY_WAGE',
    rate: '3800',
    left: true,
  },
];

async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');
  const ds = await openDataSource();
  try {
    await guardOrReset(ds, reset);
    const [admin] = (await ds.query(
      `SELECT id FROM users WHERE role = 'ADMIN' AND "deletedAt" IS NULL ORDER BY "createdAt" LIMIT 1`,
    )) as { id: string }[];
    if (!admin) throw new Error('No admin user. Run "npm run db:seed" first.');
    const actor: Actor = { id: admin.id, fullName: 'Demo data', role: 'ADMIN' };
    await run(ds, actor);
    console.log('\nDemo data is ready.');
  } finally {
    await ds.destroy();
  }
}

async function run(ds: DataSource, actor: Actor): Promise<void> {
  const empTypes = await idsByName(ds, 'employee_types');
  const workTypes = await idsByName(ds, 'site_work_types');
  const contractTypes = await idsByName(ds, 'contract_types');
  const machineCats = await idsByName(ds, 'machine_categories');
  const supplierTypes = await idsByName(ds, 'supplier_types');
  const materials = await idsByName(ds, 'materials');

  // ---------- Employees ----------
  const emp = new Map<string, { id: string; first: string; input: unknown }>();
  for (const [i, e] of EMPLOYEES.entries()) {
    const place = PLACES[i % 4]!;
    const join = ago(between(150, 900));
    const input = employeeSchema.parse({
      firstName: e.first,
      lastName: e.last,
      nameWithInitials: `${e.first[0]}. ${e.last}`,
      callingName: i % 3 === 0 ? e.first : '',
      nic: nicFor(between(1972, 2003), !!e.female, 1000 + i * 37),
      primaryTypeId: need(empTypes, e.type, 'employee type'),
      skillIds: [],
      skillLevel: e.skill,
      employmentType: e.kind,
      payRate: e.rate,
      otHourlyRate: e.ot ?? '',
      joinDate: join,
      leftDate: e.left ? ago(95) : '',
      status: e.left ? 'LEFT' : 'ACTIVE',
      doNotRehire: false,
      doNotRehireReason: '',
      phones: [
        {
          number: `07${between(0, 8)}${String(4100000 + i * 7919).slice(0, 7)}`,
          label: 'MOBILE',
          isPrimary: true,
        },
      ],
      addressLine: `${between(3, 240)}, ${pick(['Temple Road', 'Main Street', 'Lake Road', 'School Lane', 'Station Road'])}`,
      city: place.city,
      district: place.district,
      province: place.province,
      emergencyContactName:
        i % 2 === 0 ? `${pick(['Mala', 'Kumari', 'Sita', 'Anoma'])} ${e.last}` : '',
      emergencyContactPhone: i % 2 === 0 ? `071${String(5200000 + i * 811).slice(0, 7)}` : '',
      emergencyContactRelationship: i % 2 === 0 ? 'Wife' : '',
      bankName: e.kind === 'MONTHLY' ? 'Bank of Ceylon' : '',
      bankBranch: e.kind === 'MONTHLY' ? place.city : '',
      bankAccountNo: e.kind === 'MONTHLY' ? `00${70000000 + i * 1931}` : '',
      photoFileId: null,
      nicFrontFileId: null,
      nicBackFileId: null,
      notes: '',
    });
    const res = await employees.createEmployee(ds, input, actor);
    emp.set(`${e.first} ${e.last}`, { id: res.id, first: e.first, input });
  }
  const E = (name: string) => emp.get(name)!.id;
  log(`Employees: ${emp.size}`);

  // ---------- Clients ----------
  const clientIds: string[] = [];
  const clientDefs = [
    { type: 'INDIVIDUAL', first: 'Nimal', last: 'Silva', place: PLACES[0] },
    { type: 'INDIVIDUAL', first: 'Priyanka', last: 'Perera', place: PLACES[6] },
    {
      type: 'COMPANY',
      first: 'Ravi',
      last: 'Fernando',
      company: 'Fernando Holdings (Pvt) Ltd',
      place: PLACES[7],
    },
    { type: 'INDIVIDUAL', first: 'Sarath', last: 'Jayasinghe', place: PLACES[4] },
    {
      type: 'COMPANY',
      first: 'Mohamed',
      last: 'Rizvi',
      company: 'Wijaya Traders',
      place: PLACES[3],
    },
    { type: 'INDIVIDUAL', first: 'Kumudu', last: 'Bandara', place: PLACES[1] },
  ] as const;
  for (const [i, c] of clientDefs.entries()) {
    const input = clientSchema.parse({
      clientType: c.type,
      companyName: 'company' in c ? c.company : '',
      businessRegNo: 'company' in c ? `PV ${between(10000, 99999)}` : '',
      firstName: c.first,
      lastName: c.last,
      contactDesignation: 'company' in c ? 'Director' : '',
      origin: 'LOCAL',
      countryCode: 'LK',
      nic:
        c.type === 'INDIVIDUAL'
          ? nicFor(between(1960, 1985), i === 1 || i === 5, 5000 + i * 53)
          : '',
      passportNo: '',
      phones: [
        {
          number: `077${String(3300000 + i * 4721).slice(0, 7)}`,
          label: 'MOBILE',
          isPrimary: true,
        },
      ],
      emails:
        i % 2 === 0
          ? [{ value: `${c.first.toLowerCase()}.${c.last.toLowerCase()}@example.com` }]
          : [],
      addressLine: `${between(5, 120)}, ${pick(['Hill Street', 'Peradeniya Road', 'Galle Road', 'Kandy Road'])}`,
      city: c.place.city,
      district: c.place.district,
      province: c.place.province,
      status: 'ACTIVE',
      notes: '',
    });
    clientIds.push((await clients.createClient(ds, input, actor)).id);
  }
  // One client abroad (builds a house back home).
  clientIds.push(
    (
      await clients.createClient(
        ds,
        clientSchema.parse({
          clientType: 'INDIVIDUAL',
          companyName: '',
          businessRegNo: '',
          firstName: 'Dinuka',
          lastName: 'Ranasinghe',
          contactDesignation: '',
          origin: 'FOREIGN',
          countryCode: 'GB',
          nic: '',
          passportNo: 'N1234567',
          phones: [{ number: '+447700900123', label: 'WHATSAPP', isPrimary: true }],
          emails: [{ value: 'dinuka.r@example.com' }],
          addressLine: '14 Elm Grove\nLondon E17 6AB',
          city: 'London',
          district: '',
          province: '',
          status: 'ACTIVE',
          notes: 'Prefers WhatsApp. Lives in London; a relative visits the site.',
        }),
        actor,
      )
    ).id,
  );
  log(`Clients: ${clientIds.length}`);

  // ---------- Sites ----------
  const full = need(contractTypes, 'Labour + materials', 'contract type');
  const labour = need(contractTypes, 'Labour only', 'contract type');
  type SiteDef = {
    key: string;
    name: string;
    client: number;
    work: string;
    contract: string;
    status: 'NOT_STARTED' | 'IN_PROGRESS' | 'ON_HOLD';
    finishAt?: number;
    place: (typeof PLACES)[number];
    start: number;
    months: number;
    value: string;
    budget: string;
    supervisor: string;
    map: string;
    description: string;
  };
  const SITES: SiteDef[] = [
    {
      key: 'bandara',
      name: 'Bandara two-storey house',
      client: 5,
      work: 'New construction',
      contract: full,
      status: 'IN_PROGRESS',
      finishAt: 48,
      place: PLACES[1],
      start: 125,
      months: 3,
      value: '4200000',
      budget: '3600000',
      supervisor: 'Chaminda Rathnayake',
      map: '7.2591, 80.5965',
      description: 'Two-storey house, 1,450 sq ft. Handed over.',
    },
    {
      key: 'silva',
      name: 'Silva residence',
      client: 0,
      work: 'New construction',
      contract: full,
      status: 'IN_PROGRESS',
      place: PLACES[0],
      start: 92,
      months: 10,
      value: '18500000',
      budget: '15500000',
      supervisor: 'Nuwan Bandara',
      map: '7.2906, 80.6337',
      description: 'Three-bedroom house with a roof terrace, 2,200 sq ft.',
    },
    {
      key: 'perera',
      name: 'Perera house extension',
      client: 1,
      work: 'Extension',
      contract: labour,
      status: 'IN_PROGRESS',
      place: PLACES[6],
      start: 60,
      months: 4,
      value: '3200000',
      budget: '1400000',
      supervisor: 'Chaminda Rathnayake',
      map: '6.8649, 79.8997',
      description: 'Upper-floor extension. Client buys the materials.',
    },
    {
      key: 'fernando',
      name: 'Fernando villa renovation',
      client: 2,
      work: 'Renovation',
      contract: full,
      status: 'IN_PROGRESS',
      place: PLACES[7],
      start: 52,
      months: 3,
      value: '2400000',
      budget: '1300000',
      supervisor: 'Nuwan Bandara',
      map: '6.0329, 80.2168',
      description: 'Kitchen, bathrooms and new floor tiles.',
    },
    {
      key: 'jayasinghe',
      name: 'Jayasinghe roof repair',
      client: 3,
      work: 'Repair & maintenance',
      contract: full,
      status: 'ON_HOLD',
      place: PLACES[4],
      start: 40,
      months: 1,
      value: '650000',
      budget: '280000',
      supervisor: 'Chaminda Rathnayake',
      map: '7.4863, 80.3623',
      description: 'Roof timber replacement. On hold until the client approves extra rafters.',
    },
    {
      key: 'wijaya',
      name: 'Wijaya Traders shop building',
      client: 4,
      work: 'New construction',
      contract: full,
      status: 'NOT_STARTED',
      place: PLACES[3],
      start: -14,
      months: 8,
      value: '9800000',
      budget: '8200000',
      supervisor: 'Nuwan Bandara',
      map: '7.4675, 80.6234',
      description: 'Two-storey shop with an office above. Starts next fortnight.',
    },
    {
      key: 'ranasinghe',
      name: 'Ranasinghe holiday home',
      client: 6,
      work: 'New construction',
      contract: full,
      status: 'IN_PROGRESS',
      place: PLACES[2],
      start: 20,
      months: 9,
      value: '12600000',
      budget: '10800000',
      supervisor: 'Nuwan Bandara',
      map: '7.3290, 80.6250',
      description: 'Client lives in the UK; progress photos sent weekly.',
    },
  ];
  const site = new Map<
    string,
    { id: string; def: SiteDef; input: ReturnType<typeof siteSchema.parse> }
  >();
  for (const s of SITES) {
    const start = ago(s.start);
    const input = siteSchema.parse({
      name: s.name,
      clientId: clientIds[s.client],
      workTypeId: need(workTypes, s.work, 'work type'),
      contractTypeId: s.contract,
      status: s.status,
      supervisorId: E(s.supervisor),
      addressLine: `${between(10, 200)}, ${pick(['Temple Road', 'Lake Drive', 'Hill Street', 'New Road'])}`,
      city: s.place.city,
      district: s.place.district,
      province: s.place.province,
      mapUrl: s.map,
      startDate: s.status === 'NOT_STARTED' ? '' : start,
      expectedEndDate: addDays(start, s.months * 30),
      actualEndDate: '',
      contractValue: s.value,
      budget: s.budget,
      description: s.description,
      photoFileIds: [],
    });
    const res = await sites.createSite(ds, input, actor);
    site.set(s.key, { id: res.id, def: s, input });
  }
  const S = (key: string) => site.get(key)!.id;
  log(`Sites: ${site.size}`);

  // Payment plans (stages must add up to the contract value).
  const plans: Record<string, [string, string, number | null][]> = {
    bandara: [
      ['Advance', '30', 125],
      ['Foundation & slab', '30', 100],
      ['Roof', '25', 70],
      ['Handover', '15', 48],
    ],
    silva: [
      ['Advance', '20', 92],
      ['Foundation', '20', 60],
      ['Ground-floor slab', '20', 20],
      ['Roof', '25', -60],
      ['Handover', '15', -200],
    ],
    perera: [
      ['Advance', '30', 60],
      ['Upper slab', '40', 25],
      ['Completion', '30', -50],
    ],
    fernando: [
      ['Advance', '40', 52],
      ['Kitchen & bathrooms', '40', 12],
      ['Completion', '20', -30],
    ],
    jayasinghe: [
      ['Advance', '50', 40],
      ['Completion', '50', -10],
    ],
    wijaya: [
      ['Advance', '25', -14],
      ['Foundation', '25', -60],
      ['Structure', '30', -150],
      ['Handover', '20', -230],
    ],
    ranasinghe: [
      ['Advance', '30', 20],
      ['Foundation', '20', -25],
      ['Structure', '30', -120],
      ['Handover', '20', -250],
    ],
  };
  for (const [key, stages] of Object.entries(plans)) {
    await sites.savePaymentPlan(
      ds,
      paymentPlanSchema.parse({
        siteId: S(key),
        stages: stages.map(([name, pct, due]) => ({
          id: '',
          name,
          basis: 'PERCENT',
          percent: pct,
          amount: '',
          dueDate: due === null ? '' : ago(due),
          milestone: '',
        })),
      }),
      actor,
    );
  }
  await sites.addVariation(
    ds,
    variationSchema.parse({
      siteId: S('silva'),
      date: ago(30),
      description: 'Extra boundary wall on the north side',
      amount: '480000',
    }),
    actor,
  );
  await sites.addVariation(
    ds,
    variationSchema.parse({
      siteId: S('bandara'),
      date: ago(70),
      description: 'Granite stairs instead of tiles',
      amount: '210000',
    }),
    actor,
  );
  await sites.addVariation(
    ds,
    variationSchema.parse({
      siteId: S('fernando'),
      date: ago(10),
      description: 'Extra wall tiles in the pantry',
      amount: '95000',
    }),
    actor,
  );
  log('Payment plans and extra work');

  // Client payments: pay the stages that are due, a few partly; one overdue stage left open.
  const stageRows = (await ds.query(
    `SELECT id, "siteId", name, amount::text AS amount, "dueDate"::text AS "dueDate" FROM site_payment_stages ORDER BY "sortOrder"`,
  )) as { id: string; siteId: string; name: string; amount: string; dueDate: string | null }[];
  const variations = (await ds.query(
    `SELECT id, "siteId", amount::text AS amount, date::text AS date FROM site_variations`,
  )) as { id: string; siteId: string; amount: string; date: string }[];
  let receipts = 0;
  const pay = async (
    siteKey: string,
    target: string,
    date: string,
    amount: string,
    method: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE',
  ) => {
    await sites.recordPayment(
      ds,
      paymentSchema.parse({
        siteId: S(siteKey),
        target,
        paymentDate: date,
        amount,
        method,
        referenceNo: method === 'BANK_TRANSFER' ? `TT${between(100000, 999999)}` : '',
        chequeNo: method === 'CHEQUE' ? String(between(100000, 999999)) : '',
        chequeBank: method === 'CHEQUE' ? pick(['Commercial Bank', 'Sampath Bank', 'HNB']) : '',
        chequeDate: method === 'CHEQUE' ? date : '',
        slipFileId: null,
        notes: '',
      }),
      actor,
    );
    receipts++;
  };
  // How much of each due stage the client has paid (1 = all).
  const paidShare: Record<string, (stage: string) => number> = {
    bandara: () => 1,
    silva: (n) => (n === 'Ground-floor slab' ? 0.5 : 1),
    perera: (n) => (n === 'Upper slab' ? 0 : 1),
    fernando: (n) => (n === 'Kitchen & bathrooms' ? 0 : 1),
    jayasinghe: () => 1,
    ranasinghe: () => 1,
  };
  for (const [key, share] of Object.entries(paidShare)) {
    for (const st of stageRows.filter(
      (x) => x.siteId === S(key) && x.dueDate && x.dueDate <= TODAY,
    )) {
      const part = share(st.name);
      if (!part) continue;
      const amount = (Math.round(Number(st.amount) * part * 100) / 100).toFixed(2);
      await pay(
        key,
        `stage:${st.id}`,
        minDate(addDays(st.dueDate!, between(0, 6)), TODAY),
        amount,
        key === 'ranasinghe'
          ? 'BANK_TRANSFER'
          : pick(['BANK_TRANSFER', 'CHEQUE', 'BANK_TRANSFER', 'CASH']),
      );
    }
  }
  for (const v of variations.filter((x) => x.siteId === S('bandara') || x.siteId === S('silva')))
    await pay(
      v.siteId === S('bandara') ? 'bandara' : 'silva',
      `variation:${v.id}`,
      addDays(v.date, 9),
      v.amount,
      'CASH',
    );
  log(`Client payments: ${receipts}`);

  // ---------- Workers on sites ----------
  type Crew = { site: string; people: string[]; from: number; to?: number };
  const CREWS: Crew[] = [
    {
      site: 'bandara',
      people: ['Kamal Perera', 'Ajith Kumara', 'Ruwan Herath', 'Gayan Madushanka', 'Kasun Lakmal'],
      from: 125,
      to: 96,
    },
    {
      site: 'bandara',
      people: [
        'Kamal Perera',
        'Ajith Kumara',
        'Ruwan Herath',
        'Gayan Madushanka',
        'Kasun Lakmal',
        'Saman Kumarasiri',
        'Nimal Weerasinghe',
      ],
      from: 95,
      to: 48,
    },
    {
      site: 'silva',
      people: [
        'Sunil Fernando',
        'Mahesh Gunawardena',
        'Tharindu Silva',
        'Roshan Pathirana',
        'Sampath Ekanayake',
      ],
      from: 92,
    },
    { site: 'silva', people: ['Kamal Perera', 'Ruwan Herath', 'Gayan Madushanka'], from: 47 },
    { site: 'perera', people: ['Lalith Senanayake', 'Dinesh Karunaratne'], from: 60 },
    { site: 'perera', people: ['Ajith Kumara', 'Kasun Lakmal'], from: 47, to: 25 },
    {
      site: 'fernando',
      people: ['Saman Kumarasiri', 'Nimal Weerasinghe', 'Asanka Dissanayake'],
      from: 47,
    },
    { site: 'fernando', people: ['Pradeep Jayasuriya'], from: 52, to: 30 },
    { site: 'jayasinghe', people: ['Ajith Kumara', 'Kasun Lakmal'], from: 24, to: 9 },
    { site: 'ranasinghe', people: ['Pradeep Jayasuriya'], from: 19 },
    { site: 'ranasinghe', people: ['Ajith Kumara', 'Kasun Lakmal'], from: 8 },
  ];
  for (const c of CREWS) {
    await workforce.assignEmployees(
      ds,
      assignSchema.parse({
        siteId: S(c.site),
        employeeIds: c.people.map(E),
        startDate: ago(c.from),
        endDate: c.to === undefined ? '' : ago(c.to),
        roleOnSite: '',
        notes: '',
      }),
      actor,
    );
  }
  log(`Site assignments: ${CREWS.reduce((a, c) => a + c.people.length, 0)}`);

  // ---------- Attendance ----------
  // Day sheets per site: most present, a few half days / absences / leave, OT on busy days.
  // Today: the running sites are marked with check-in only (still on site), except Perera.
  const byDay = new Map<string, Map<string, string[]>>(); // date → site → employees
  for (const c of CREWS) {
    for (const d of workDays(ago(c.from), c.to === undefined ? TODAY : ago(c.to))) {
      const perSite = byDay.get(d) ?? new Map<string, string[]>();
      perSite.set(c.site, [...(perSite.get(c.site) ?? []), ...c.people]);
      byDay.set(d, perSite);
    }
  }
  const onHoldFrom = ago(9); // Jayasinghe stopped then
  let marked = 0;
  for (const d of [...byDay.keys()].sort()) {
    for (const [siteKey, people] of byDay.get(d)!) {
      if (d === TODAY && siteKey === 'perera') continue; // shows "not marked today" on the dashboard
      if (siteKey === 'jayasinghe' && d > onHoldFrom) continue;
      const busy = rand() < 0.25;
      const rows = people.map((name) => {
        const r = rand();
        const status = r < 0.86 ? 'PRESENT' : r < 0.91 ? 'HALF_DAY' : r < 0.96 ? 'ABSENT' : 'LEAVE';
        const working = status === 'PRESENT' || status === 'HALF_DAY';
        const out =
          status === 'HALF_DAY'
            ? '12:00'
            : busy && rand() < 0.7
              ? pick(['18:00', '18:30', '19:00'])
              : '17:00';
        return {
          employeeId: E(name),
          status,
          checkIn: working ? (rand() < 0.15 ? '08:15' : '08:00') : '',
          checkOut: working && d !== TODAY ? out : '',
          breakMinutes: status === 'PRESENT' ? 60 : 0,
          notes: status === 'LEAVE' ? 'Family function' : '',
        };
      });
      marked += await workforce.saveAttendanceSheet(
        ds,
        attendanceSheetSchema.parse({ siteId: S(siteKey), date: d, rows }),
        actor,
      );
    }
  }
  log(`Attendance days marked: ${marked}`);

  // ---------- Advances (before the pay runs that take them back) ----------
  const advance = async (name: string, daysAgo: number, amount: string) =>
    payroll.giveAdvance(
      ds,
      advanceSchema.parse({
        employeeId: E(name),
        date: ago(daysAgo),
        amount,
        method: 'CASH',
        referenceNo: '',
        notes: '',
      }),
      actor,
    );
  await advance('Gayan Madushanka', 80, '5000');
  await advance('Ruwan Herath', 45, '10000');
  await advance('Tharindu Silva', 20, '7500');
  await advance('Kasun Lakmal', 3, '6000'); // still outstanding
  log('Advances: 4');

  // ---------- Weekly pay runs (Mon–Sun) ----------
  // Every full week is paid; the week before last is only part paid (wages owed);
  // last week and this week have no pay run yet (estimated labour).
  let monday = ago(126);
  while (weekday(monday) !== 1) monday = addDays(monday, -1);
  let runs = 0;
  for (; addDays(monday, 6) <= ago(14); monday = addDays(monday, 7)) {
    const from = monday;
    const to = addDays(monday, 6);
    const preview = await payroll.previewPayRun(ds, from, to);
    const ids = preview.filter((p) => !p.blockedBy).map((p) => p.employeeId);
    if (!ids.length) continue;
    const res = await payroll.createPayRun(
      ds,
      createPayRunSchema.parse({
        periodFrom: from,
        periodTo: to,
        employeeIds: ids,
        notes: `Week ending ${to}`,
      }),
      actor,
    );
    runs++;
    const paidOn = addDays(to, 1);
    if (to > ago(21)) {
      // The latest run: pay only some people, and one of them partly.
      const run = (await payroll.getPayRun(ds, res.id))!;
      for (const [i, line] of run.lines.entries()) {
        if (i % 5 === 0) continue; // a few still unpaid
        const amount =
          i % 5 !== 1 ? line.balance : (Math.floor(Number(line.balance) / 2000) * 1000).toFixed(2);
        if (Number(amount) <= 0) continue;
        await payroll.recordWagePayment(
          ds,
          {
            lineId: line.id,
            paymentDate: paidOn,
            amount,
            method: 'CASH',
            referenceNo: null,
            notes: null,
          },
          actor,
        );
      }
    } else {
      await payroll
        .payAllRemaining(
          ds,
          { payRunId: res.id, paymentDate: paidOn, method: 'CASH', referenceNo: null },
          actor,
        )
        .catch(() => undefined); // nothing left to pay (advances took it all)
    }
  }
  log(`Pay runs: ${runs}`);

  // ---------- Machines ----------
  const mixed = (name: string) => need(machineCats, name, 'machine category');
  const MACHINES = [
    {
      name: 'Concrete mixer (1 bag)',
      cat: 'Equipment',
      brand: 'Kirloskar',
      meter: 'HOURS',
      price: '385000',
      at: 'silva',
      since: 90,
    },
    {
      name: 'Concrete mixer (half bag)',
      cat: 'Equipment',
      brand: 'Atlas',
      meter: 'HOURS',
      price: '265000',
      at: 'bandara',
      since: 124,
    },
    {
      name: 'Poker vibrator',
      cat: 'Power tool',
      brand: 'Honda',
      meter: 'NONE',
      price: '78000',
      at: 'silva',
      since: 88,
    },
    {
      name: 'Plate compactor',
      cat: 'Equipment',
      brand: 'Wacker Neuson',
      meter: 'HOURS',
      price: '310000',
      at: 'fernando',
      since: 50,
    },
    {
      name: 'Diesel generator 7.5 kVA',
      cat: 'Equipment',
      brand: 'Kipor',
      meter: 'HOURS',
      price: '420000',
      at: 'silva',
      since: 85,
    },
    {
      name: 'Bar bending machine',
      cat: 'Power tool',
      brand: 'Kirloskar',
      meter: 'NONE',
      price: '165000',
      at: 'silva',
      since: 80,
    },
    {
      name: 'Angle grinder',
      cat: 'Power tool',
      brand: 'Bosch',
      meter: 'NONE',
      price: '24500',
      at: null,
      since: 200,
    },
    {
      name: 'Water pump 2"',
      cat: 'Equipment',
      brand: 'Honda',
      meter: 'HOURS',
      price: '68000',
      at: 'perera',
      since: 55,
    },
    {
      name: 'Tipper truck',
      cat: 'Vehicle',
      brand: 'Isuzu',
      meter: 'KM',
      price: '6850000',
      at: null,
      since: 400,
      reg: 'LB-4521',
    },
    {
      name: 'Mini excavator',
      cat: 'Heavy machinery',
      brand: 'Kubota',
      meter: 'HOURS',
      price: '9200000',
      at: null,
      since: 300,
    },
  ] as const;
  const mch = new Map<string, string>();
  for (const m of MACHINES) {
    const res = await machines.createMachine(
      ds,
      createMachineSchema.parse({
        name: m.name,
        categoryId: mixed(m.cat),
        brand: m.brand,
        model: '',
        serialNo: `SN${between(100000, 999999)}`,
        registrationNo: 'reg' in m ? m.reg : '',
        purchaseDate: ago(m.since + between(20, 300)),
        purchasePrice: m.price,
        purchasedFrom: pick([
          'Kandy Machinery Centre',
          'Lanka Tools (Pvt) Ltd',
          'Ceylon Equipment Co.',
        ]),
        purchaseLocation: 'Kandy',
        warrantyUntil: '',
        meterUnit: m.meter,
        meterReading: m.meter === 'NONE' ? '' : String(between(120, 2400)),
        conditionNotes: '',
        photoFileIds: [],
        notes: '',
        status: 'WORKING',
        locationType: m.at ? 'SITE' : 'STORE',
        siteId: m.at ? S(m.at) : null,
        startDate: ago(m.since),
      }),
      actor,
    );
    mch.set(m.name, res.id);
  }
  const move = async (
    name: string,
    to: string | null,
    daysAgo: number,
    by: string,
    reason: string,
  ) =>
    machines.moveMachine(
      ds,
      moveMachineSchema.parse({
        machineId: mch.get(name),
        toType: to ? 'SITE' : 'STORE',
        toSiteId: to ? S(to) : null,
        movedOn: ago(daysAgo),
        movedByEmployeeId: E(by),
        reason,
      }),
      actor,
    );
  await move('Mini excavator', 'silva', 91, 'Sampath Ekanayake', 'Foundation excavation');
  await move('Mini excavator', null, 78, 'Sampath Ekanayake', 'Excavation done');
  await move('Mini excavator', 'ranasinghe', 19, 'Sampath Ekanayake', 'Foundation excavation');
  await move(
    'Concrete mixer (half bag)',
    'fernando',
    47,
    'Upul Samarasinghe',
    'Bandara house finished',
  );
  await move('Angle grinder', 'fernando', 40, 'Upul Samarasinghe', 'Tile cutting');
  await move('Plate compactor', 'ranasinghe', 15, 'Upul Samarasinghe', 'Base compaction');
  const service = async (
    name: string,
    daysAgo: number,
    type: 'SERVICE' | 'REPAIR',
    what: string,
    cost: string,
    vendor: string,
  ) => {
    // Charge the site the machine was on that day.
    const moves = (await machines.getMachine(ds, mch.get(name)!))!.movements;
    await machines.addMaintenance(
      ds,
      maintenanceSchema.parse({
        machineId: mch.get(name),
        siteId: siteOnDate(moves, ago(daysAgo)),
        date: ago(daysAgo),
        type,
        description: what,
        cost,
        vendor,
        meterReading: '',
        nextServiceDate: type === 'SERVICE' ? ago(daysAgo - 90) : '',
        nextServiceMeter: '',
        billFileId: null,
        markWorking: false,
      }),
      actor,
    );
  };
  await service(
    'Concrete mixer (1 bag)',
    60,
    'REPAIR',
    'Drum gear replaced',
    '18500',
    'Kandy Machinery Centre',
  );
  await service(
    'Diesel generator 7.5 kVA',
    35,
    'SERVICE',
    'Oil, oil filter and air filter',
    '9500',
    'Kipor Service Kandy',
  );
  await service('Mini excavator', 85, 'SERVICE', '250-hour service', '42000', 'Kubota Lanka');
  await service(
    'Tipper truck',
    25,
    'SERVICE',
    'Full service and brake pads',
    '38500',
    'Isuzu DPMC Kandy',
  );
  await service(
    'Plate compactor',
    30,
    'REPAIR',
    'Starter rope and clutch',
    '12500',
    'Kandy Machinery Centre',
  );
  await service(
    'Water pump 2"',
    12,
    'REPAIR',
    'Impeller replaced',
    '6800',
    'Honda Service Nugegoda',
  );
  // A broken one and a missing one, so those screens have something to show.
  await machines.changeStatus(
    ds,
    statusChangeSchema.parse({
      machineId: mch.get('Poker vibrator'),
      toStatus: 'BROKEN',
      date: ago(6),
      reason: 'Motor burnt out',
      lastSeen: '',
      foundType: undefined,
      foundSiteId: null,
      disposalValue: '',
    }),
    actor,
  );
  await machines.changeStatus(
    ds,
    statusChangeSchema.parse({
      machineId: mch.get('Angle grinder'),
      toStatus: 'MISSING',
      date: ago(4),
      reason: 'Not in the site store after the weekend',
      lastSeen: 'Fernando villa site store, last Saturday',
      foundType: undefined,
      foundSiteId: null,
      disposalValue: '',
    }),
    actor,
  );
  log(`Machines: ${mch.size} with moves, repairs, one broken and one missing`);

  // ---------- Suppliers, drivers, deliveries, payments ----------
  const SUPPLIERS = [
    {
      name: 'Lanka Hardware Stores',
      type: 'Hardware',
      owner: 'Sunil Jayasinghe',
      place: PLACES[1],
      drivers: [['Ruwan', 'LB-4521']],
    },
    {
      name: 'Mahaweli Sand Suppliers',
      type: 'Sand',
      owner: 'Gamini Rajapaksha',
      place: PLACES[2],
      drivers: [
        ['Chamara', 'LF-2290'],
        ['Nalin', 'LG-7735'],
      ],
    },
    {
      name: 'Ruwan Metal Quarry',
      type: 'Metal (aggregate)',
      owner: 'Ruwan Wijeratne',
      place: PLACES[3],
      drivers: [['Sanjeewa', 'LJ-1184']],
    },
    {
      name: 'Siri Brick & Block Works',
      type: 'Bricks & blocks',
      owner: 'Sirisena Ratnayake',
      place: PLACES[4],
      drivers: [['Ashoka', 'LK-6612']],
    },
    {
      name: 'Kandy Cement Centre',
      type: 'Cement',
      owner: 'Faizal Mohamed',
      place: PLACES[0],
      drivers: [],
    },
    {
      name: 'Lanka Steel Traders',
      type: 'Steel',
      owner: 'Dammika Perera',
      place: PLACES[5],
      drivers: [['Viraj', 'LP-3307']],
    },
    {
      name: 'Galle Timber Depot',
      type: 'Timber',
      owner: 'Sumith Liyanage',
      place: PLACES[7],
      drivers: [['Kapila', 'SP-4410']],
    },
  ] as const;
  const sup = new Map<string, { id: string; drivers: string[] }>();
  for (const [i, s] of SUPPLIERS.entries()) {
    const res = await suppliers.createSupplier(
      ds,
      supplierSchema.parse({
        name: s.name,
        typeId: need(supplierTypes, s.type, 'supplier type'),
        ownerName: s.owner,
        phones: [
          {
            number: `081${String(2200000 + i * 3331).slice(0, 7)}`,
            label: 'OFFICE',
            isPrimary: true,
          },
          {
            number: `077${String(6100000 + i * 2711).slice(0, 7)}`,
            label: 'MOBILE',
            isPrimary: false,
          },
        ],
        addressLine: `${between(10, 400)}, ${pick(['Kandy Road', 'Main Street', 'Colombo Road'])}`,
        province: s.place.province,
        district: s.place.district,
        city: s.place.city,
        bankName: i % 2 === 0 ? 'Commercial Bank' : '',
        bankBranch: i % 2 === 0 ? s.place.city : '',
        bankAccountName: i % 2 === 0 ? s.name : '',
        bankAccountNo: i % 2 === 0 ? `1000${between(100000, 999999)}` : '',
        status: 'ACTIVE',
        notes: i === 1 ? 'Delivers on Tuesdays and Fridays. Call a day ahead.' : '',
      }),
      actor,
    );
    for (const [d, v] of s.drivers)
      await suppliers.addDriver(
        ds,
        {
          supplierId: res.id,
          name: d,
          phone: `+9471${String(4400000 + i * 977).slice(0, 7)}`,
          vehicleNo: v,
          notes: null,
        },
        actor,
      );
    const drivers = (await suppliers.listDrivers(ds, res.id)).map((d) => d.id);
    sup.set(s.name, { id: res.id, drivers });
  }
  log(`Suppliers: ${sup.size}`);

  // What each kind of supplier sells: [material, unit price, min qty, max qty].
  const CATALOGUE: Record<string, [string, number, number, number][]> = {
    'Lanka Hardware Stores': [
      ['Binding wire', 520, 10, 40],
      ['Cement 50 kg', 2450, 10, 40],
    ],
    'Mahaweli Sand Suppliers': [['Sand', 18500, 2, 4]],
    'Ruwan Metal Quarry': [
      ['Metal 3/4"', 16500, 2, 4],
      ['Metal 1/2"', 17500, 1, 2],
      ['Quarry dust', 9500, 1, 3],
    ],
    'Siri Brick & Block Works': [
      ['Cement blocks 6"', 95, 400, 1200],
      ['Bricks', 32, 1000, 3000],
    ],
    'Kandy Cement Centre': [['Cement 50 kg', 2380, 40, 120]],
    'Lanka Steel Traders': [['Steel bars', 365, 300, 1200]],
    'Galle Timber Depot': [['Timber', 1150, 40, 160]],
  };
  // Which suppliers serve which materials sites, how often, and since when.
  const ORDERS: { site: string; from: number; to: number; suppliers: string[]; count: number }[] = [
    {
      site: 'bandara',
      from: 122,
      to: 52,
      suppliers: [
        'Mahaweli Sand Suppliers',
        'Ruwan Metal Quarry',
        'Siri Brick & Block Works',
        'Kandy Cement Centre',
        'Lanka Steel Traders',
        'Galle Timber Depot',
      ],
      count: 12,
    },
    {
      site: 'silva',
      from: 90,
      to: 1,
      suppliers: [
        'Mahaweli Sand Suppliers',
        'Ruwan Metal Quarry',
        'Siri Brick & Block Works',
        'Kandy Cement Centre',
        'Lanka Steel Traders',
        'Lanka Hardware Stores',
      ],
      count: 18,
    },
    {
      site: 'fernando',
      from: 50,
      to: 2,
      suppliers: ['Lanka Hardware Stores', 'Mahaweli Sand Suppliers', 'Kandy Cement Centre'],
      count: 6,
    },
    {
      site: 'jayasinghe',
      from: 38,
      to: 12,
      suppliers: ['Galle Timber Depot', 'Lanka Hardware Stores'],
      count: 3,
    },
    {
      site: 'ranasinghe',
      from: 18,
      to: 0,
      suppliers: ['Ruwan Metal Quarry', 'Mahaweli Sand Suppliers', 'Lanka Steel Traders'],
      count: 4,
    },
  ];
  const deliveries: { id: string; supplier: string; date: string }[] = [];
  for (const o of ORDERS) {
    for (let i = 0; i < o.count; i++) {
      const supplierName = o.suppliers[i % o.suppliers.length]!;
      const s = sup.get(supplierName)!;
      const date = ago(Math.round(o.from - ((o.from - o.to) * i) / Math.max(1, o.count - 1)));
      const lines = CATALOGUE[supplierName]!.filter((_x, k) => k === 0 || rand() < 0.5).map(
        ([mat, price, lo, hi]) => ({
          materialId: need(materials, mat, 'material'),
          quantity: String(between(lo, hi)),
          unitPrice: String(price),
        }),
      );
      const transport =
        supplierName === 'Kandy Cement Centre' || supplierName === 'Lanka Hardware Stores'
          ? ''
          : String(pick([2500, 3500, 4500]));
      const paidNow = supplierName === 'Lanka Hardware Stores' && rand() < 0.6;
      const res = await suppliers.createDelivery(
        ds,
        deliverySchema.parse({
          supplierId: s.id,
          siteId: S(o.site),
          driverId: s.drivers.length ? pick(s.drivers) : '',
          deliveryDate: date,
          billNo: `${supplierName.slice(0, 3).toUpperCase()}-${2400 + deliveries.length}`,
          billFileId: null,
          transportCharge: transport,
          notes: '',
          items: lines,
          paidNow,
          paidAmount: paidNow
            ? lines.reduce((a, l) => a + Number(l.quantity) * Number(l.unitPrice), 0).toFixed(2)
            : '',
          paidMethod: 'CASH',
          paidReference: '',
        }),
        actor,
      );
      deliveries.push({ id: res.id, supplier: supplierName, date });
    }
  }
  log(`Deliveries: ${deliveries.length}`);

  // Pay each supplier's older bills (oldest first); bills from the last ~2 weeks stay open,
  // and the timber depot is still owed for an older one.
  let spays = 0;
  for (const [name, s] of sup) {
    const bills = await suppliers.unpaidBills(ds, s.id);
    const due = bills.filter((b) => b.deliveryDate <= ago(name === 'Galle Timber Depot' ? 60 : 14));
    // Pay in batches of up to three bills, a week after the last one.
    for (let i = 0; i < due.length; i += 3) {
      const batch = due.slice(i, i + 3);
      const amount = batch.reduce((a, b) => a + Number(b.balance), 0).toFixed(2);
      const date = minDate(addDays(batch[batch.length - 1]!.deliveryDate, 7), TODAY);
      const bank = Number(amount) > 50000;
      await suppliers.recordSupplierPayment(
        ds,
        supplierPaymentSchema.parse({
          supplierId: s.id,
          paymentDate: maxDate(date, batch[batch.length - 1]!.deliveryDate),
          amount,
          method: bank ? 'BANK_TRANSFER' : 'CASH',
          referenceNo: bank ? `TT${between(100000, 999999)}` : '',
          notes: '',
          allocations: batch.map((b) => ({ deliveryId: b.id, amount: b.balance })),
        }),
        actor,
      );
      spays++;
    }
  }
  log(`Supplier payments: ${spays}`);

  // ---------- Finish the first house ----------
  // (Its machines and workers had all moved on 48 days ago.)
  const b = site.get('bandara')!;
  await sites.updateSite(
    ds,
    b.id,
    { ...b.input, status: 'COMPLETED', actualEndDate: ago(48) },
    actor,
  );
  log('Bandara house marked completed');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? (err.stack ?? err.message) : err);
  const fe = (err as { fieldErrors?: unknown }).fieldErrors;
  if (fe) console.error('Field errors:', JSON.stringify(fe, null, 2));
  process.exit(1);
});
