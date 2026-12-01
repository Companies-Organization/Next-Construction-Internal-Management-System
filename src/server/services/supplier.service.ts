import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource, EntityManager } from 'typeorm';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import type { PhoneLabel } from '@/lib/phone';
import { cmpMoney, money, subMoney, sumMoney } from '@/lib/site-money';
import { colomboToday } from '@/lib/site-plan';
import type { PaymentMethod, PaymentStatus, SiteStatus } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import {
  billPayStatus,
  formatDeliveryNo,
  formatQty,
  formatSupplierNo,
  formatSupplierPaymentNo,
  lineAmount,
  oldestBillsFirst,
  type BillKind,
  type BillPayStatus,
  type MaterialUnit,
  type SupplierStatus,
} from '@/lib/suppliers';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import type { DeliveryData, SupplierData, SupplierPaymentData } from '@/lib/validation/supplier';
import { AppError } from '@/server/auth/errors';
import {
  Delivery,
  DeliveryItem,
  Supplier,
  SupplierDriver,
  SupplierPayment,
  SupplierPaymentAllocation,
  SupplierPhone,
} from '@/server/entities';
import { diff, getEntityHistory, recordAudit, type HistoryEntry } from './audit.service';
import { assertFilesExist } from './file.service';
import { dateRangeFilter, filterValues, likePattern } from './list-helpers';
import { billedSql, hireChargeSql, hirePaidSql } from './machine-hire.sql';
import type { Actor } from './types';

const S = t.suppliers;
const FIX = 'Please fix the highlighted fields.';
const D = (v: string | number | null | undefined) => new Decimal(v ?? 0);
const m2 = (v: string | number | null | undefined) => money(D(v));

/** SQL: what has been paid against delivery `d` (recorded payments only). */
const PAID_SQL = `COALESCE((SELECT SUM(a.amount) FROM supplier_payment_allocations a
  JOIN supplier_payments p ON p.id = a."paymentId"
  WHERE a."deliveryId" = d.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0)`;

// ---------- Shapes ----------

export interface SupplierRow {
  id: string;
  supplierNo: string;
  name: string;
  typeId: string;
  typeName: string;
  ownerName: string;
  primaryPhone: string | null;
  city: string;
  district: string;
  province: string;
  status: SupplierStatus;
  billed: string;
  paid: string;
  owed: string;
}

export interface SupplierDetail extends SupplierRow {
  phones: { number: string; label: PhoneLabel; isPrimary: boolean }[];
  addressLine: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankAccountName: string | null;
  bankAccountNo: string | null;
  notes: string | null;
  createdAt: string;
}

export interface DriverRow {
  id: string;
  name: string;
  phone: string | null;
  vehicleNo: string | null;
  notes: string | null;
  isActive: boolean;
  deliveries: number;
}

export interface DeliveryRow {
  id: string;
  deliveryNo: string;
  deliveryDate: string;
  supplierId: string;
  supplierNo: string;
  supplierName: string;
  siteId: string;
  siteNo: string;
  siteName: string;
  billNo: string | null;
  items: string;
  itemsTotal: string;
  transportCharge: string;
  total: string;
  paid: string;
  balance: string;
  payStatus: BillPayStatus;
  status: PaymentStatus;
}

export interface DeliveryDetail extends DeliveryRow {
  driver: { name: string; phone: string | null; vehicleNo: string | null } | null;
  billFileId: string | null;
  notes: string | null;
  lines: {
    materialName: string;
    quantity: string;
    unit: MaterialUnit;
    unitPrice: string;
    amount: string;
  }[];
  payments: {
    paymentId: string;
    paymentNo: string;
    paymentDate: string;
    method: PaymentMethod;
    amount: string;
    status: PaymentStatus;
  }[];
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
  createdAt: string;
}

export interface SupplierPaymentRow {
  id: string;
  paymentNo: string;
  paymentDate: string;
  amount: string;
  method: PaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  status: PaymentStatus;
  voidReason: string | null;
  bills: string;
}

export interface UnpaidBill {
  /** The delivery's or the hire's id; with `kind` it names the bill. */
  id: string;
  kind: BillKind;
  /** DEL-… or HIRE-…. */
  no: string;
  /** A delivery's date, or a hire's start date. */
  date: string;
  billNo: string | null;
  siteNo: string;
  total: string;
  paid: string;
  balance: string;
}

// ---------- Helpers ----------

type Db = DataSource | EntityManager;

export const nextNo = async (em: EntityManager, seq: string): Promise<number> => {
  const [{ n }] = (await em.query(`SELECT nextval('${seq}')::int AS n`)) as [{ n: number }];
  return n;
};

/** Serialises everything that changes a supplier's balance. */
export async function lockSupplier(em: EntityManager, id: string) {
  const [s] = (await em.query(
    `SELECT id, "supplierNo", name, status FROM suppliers WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
    [id],
  )) as { id: string; supplierNo: string; name: string; status: SupplierStatus }[];
  if (!s) throw new AppError(S.errors.notFound);
  return s;
}

const sortedPhones = (phones: SupplierPhone[] = []) =>
  [...phones].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder,
  );

function snapshot(s: Supplier, typeName: string): Record<string, unknown> {
  return {
    name: s.name,
    type: typeName,
    ownerName: s.ownerName,
    phones: sortedPhones(s.phones)
      .map((p) => `${p.number} (${p.label}${p.isPrimary ? ', main' : ''})`)
      .join('; '),
    addressLine: s.addressLine,
    city: s.city,
    district: s.district,
    province: s.province,
    bankName: s.bankName,
    bankBranch: s.bankBranch,
    bankAccountName: s.bankAccountName,
    bankAccountNo: s.bankAccountNo,
    status: s.status,
    notes: s.notes,
  };
}

// ---------- Suppliers ----------

const supplierSelect = (day: string) => `
  SELECT s.id, s."supplierNo", s.name, s."typeId", ty.name AS "typeName", s."ownerName",
         (SELECT ph.number FROM supplier_phones ph WHERE ph."supplierId" = s.id
           ORDER BY ph."isPrimary" DESC, ph."sortOrder" LIMIT 1) AS "primaryPhone",
         s.city, s.district, s.province, s.status,
         ${billedSql('s', day)}::text AS billed,
         COALESCE((SELECT SUM(p.amount) FROM supplier_payments p
                    WHERE p."supplierId" = s.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0)::text AS paid
    FROM suppliers s JOIN supplier_types ty ON ty.id = s."typeId"`;

type RawSupplierRow = Omit<SupplierRow, 'owed'>;
const toRow = (r: RawSupplierRow): SupplierRow => ({
  ...r,
  billed: m2(r.billed),
  paid: m2(r.paid),
  owed: subMoney(m2(r.billed), m2(r.paid)),
});

const SUPPLIER_SORT: Record<string, string> = {
  supplierNo: '"supplierNo"',
  name: 'name',
  owed: '(billed::numeric - paid::numeric)',
  city: 'city',
};

export async function listSuppliers(
  ds: DataSource,
  q: ParsedListQuery,
  day: string = colomboToday(),
): Promise<{ rows: SupplierRow[]; total: number }> {
  const where: string[] = ['s."deletedAt" IS NULL'];
  const params: unknown[] = [];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = params.length;
    const digits = q.globalFilter.replace(/\D/g, '').replace(/^0/, '');
    let phone = '';
    if (digits.length >= 4) {
      params.push(likePattern(digits));
      phone = ` OR EXISTS (SELECT 1 FROM supplier_phones x WHERE x."supplierId" = s.id AND x.number LIKE $${params.length})
                OR EXISTS (SELECT 1 FROM supplier_drivers dr WHERE dr."supplierId" = s.id AND dr.phone LIKE $${params.length})`;
    }
    where.push(
      `(s."supplierNo" ILIKE $${n} OR s.name ILIKE $${n} OR s."ownerName" ILIKE $${n} OR s.city ILIKE $${n}
        OR EXISTS (SELECT 1 FROM supplier_drivers dr WHERE dr."supplierId" = s.id AND (dr.name ILIKE $${n} OR dr."vehicleNo" ILIKE $${n}))${phone})`,
    );
  }
  for (const [id, col] of [
    ['typeId', 's."typeId"::text'],
    ['status', 's.status::text'],
    ['province', 's.province'],
    ['district', 's.district'],
    ['city', 's.city'],
  ] as const) {
    const v = filterValues(q, id);
    if (v.length) {
      params.push(v);
      where.push(`${col} = ANY($${params.length})`);
    }
  }
  const owing = filterValues(q, 'owing');
  const outer =
    owing.length === 1
      ? owing[0] === 'yes'
        ? 'WHERE billed::numeric > paid::numeric'
        : 'WHERE billed::numeric <= paid::numeric'
      : '';
  const inner = `${supplierSelect(day)} WHERE ${where.join(' AND ')}`;
  const order =
    q.sorting
      .filter((s) => SUPPLIER_SORT[s.id])
      .map((s) => `${SUPPLIER_SORT[s.id]} ${s.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || '"supplierNo" DESC';
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM (${inner}) x ${outer}`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `SELECT * FROM (${inner}) x ${outer} ORDER BY ${order} LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as RawSupplierRow[];
  return { rows: rows.map(toRow), total };
}

export async function getSupplier(
  ds: DataSource,
  id: string,
  day: string = colomboToday(),
): Promise<SupplierDetail | null> {
  const [row] = (await ds.query(
    `${supplierSelect(day)} WHERE s.id = $1 AND s."deletedAt" IS NULL`,
    [id],
  )) as RawSupplierRow[];
  if (!row) return null;
  const s = await ds
    .getRepository(Supplier)
    .findOne({ where: { id }, relations: { phones: true } });
  if (!s) return null;
  return {
    ...toRow(row),
    phones: sortedPhones(s.phones).map((p) => ({
      number: p.number,
      label: p.label,
      isPrimary: p.isPrimary,
    })),
    addressLine: s.addressLine,
    bankName: s.bankName,
    bankBranch: s.bankBranch,
    bankAccountName: s.bankAccountName,
    bankAccountNo: s.bankAccountNo,
    notes: s.notes,
    createdAt: s.createdAt.toISOString(),
  };
}

export function getSupplierHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  return getEntityHistory(ds, 'Supplier', id);
}

async function typeNameOf(em: EntityManager, typeId: string, current?: string): Promise<string> {
  const [ty] = (await em.query(
    `SELECT name, "isActive" FROM supplier_types WHERE id = $1 AND "deletedAt" IS NULL`,
    [typeId],
  )) as { name: string; isActive: boolean }[];
  if (!ty || (!ty.isActive && typeId !== current))
    throw new AppError(FIX, { typeId: [S.errors.typeArchived] });
  return ty.name;
}

function applyInput(s: Supplier, input: SupplierData) {
  Object.assign(s, {
    name: input.name,
    typeId: input.typeId,
    ownerName: input.ownerName,
    addressLine: input.addressLine,
    city: input.city,
    district: input.district,
    province: input.province,
    bankName: input.bankName,
    bankBranch: input.bankBranch,
    bankAccountName: input.bankAccountName,
    bankAccountNo: input.bankAccountNo,
    status: input.status,
    notes: input.notes,
  });
}
const buildPhones = (input: SupplierData) =>
  input.phones.map((p, i) => Object.assign(new SupplierPhone(), { ...p, sortOrder: i }));

/** Same business name in the same city is almost always a duplicate entry. */
async function assertNotDuplicate(em: EntityManager, input: SupplierData, exceptId?: string) {
  const [clash] = (await em.query(
    `SELECT "supplierNo" FROM suppliers WHERE "deletedAt" IS NULL AND lower(name) = lower($1)
        AND lower(city) = lower($2) AND ($3::uuid IS NULL OR id <> $3)`,
    [input.name, input.city, exceptId ?? null],
  )) as { supplierNo: string }[];
  if (clash) throw new AppError(FIX, { name: [S.errors.duplicate(clash.supplierNo)] });
}

export async function createSupplier(
  ds: DataSource,
  input: SupplierData,
  actor: Actor,
): Promise<{ id: string; supplierNo: string }> {
  return ds.transaction(async (em) => {
    const typeName = await typeNameOf(em, input.typeId);
    await assertNotDuplicate(em, input);
    const s = em.getRepository(Supplier).create({
      supplierNo: formatSupplierNo(await nextNo(em, 'supplier_no_seq')),
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    applyInput(s, input);
    s.phones = buildPhones(input);
    await em.getRepository(Supplier).save(s);
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: s.id,
      action: 'CREATE',
      newValue: snapshot(s, typeName),
    });
    return { id: s.id, supplierNo: s.supplierNo };
  });
}

export async function updateSupplier(
  ds: DataSource,
  id: string,
  input: SupplierData,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    await lockSupplier(em, id);
    const s = await em
      .getRepository(Supplier)
      .findOneOrFail({ where: { id }, relations: { phones: true, type: true } });
    const before = snapshot(s, s.type.name);
    const typeName = await typeNameOf(em, input.typeId, s.typeId);
    await assertNotDuplicate(em, input, id);
    applyInput(s, input);
    s.updatedBy = actor.id;
    await em.getRepository(SupplierPhone).delete({ supplierId: id });
    s.phones = buildPhones(input).map((p) => Object.assign(p, { supplierId: id }));
    await em.getRepository(Supplier).save(s);
    const d = diff(before, snapshot(s, typeName));
    if (d)
      await recordAudit(em, actor, {
        entityType: 'Supplier',
        entityId: id,
        action: 'UPDATE',
        ...d,
      });
  });
}

export async function deleteSupplier(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const s = await lockSupplier(em, id);
    const [{ n }] = (await em.query(
      `SELECT ((SELECT count(*) FROM deliveries WHERE "supplierId" = $1)
             + (SELECT count(*) FROM machine_hires WHERE "supplierId" = $1)
             + (SELECT count(*) FROM supplier_payments WHERE "supplierId" = $1))::int AS n`,
      [id],
    )) as [{ n: number }];
    if (n > 0) throw new AppError(S.errors.hasHistory);
    await em.getRepository(SupplierDriver).softDelete({ supplierId: id });
    await em.getRepository(Supplier).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: id,
      action: 'DELETE',
      oldValue: { supplierNo: s.supplierNo, name: s.name },
    });
  });
}

export async function supplierTypeOptions(ds: DataSource, current?: string) {
  return (await ds.query(
    `SELECT id AS value, name AS label FROM supplier_types
      WHERE "deletedAt" IS NULL AND ("isActive" OR id = $1) ORDER BY "sortOrder", name`,
    [current ?? null],
  )) as { value: string; label: string }[];
}

export async function supplierCities(ds: DataSource): Promise<string[]> {
  const rows = (await ds.query(
    `SELECT DISTINCT city FROM suppliers WHERE "deletedAt" IS NULL ORDER BY city`,
  )) as { city: string }[];
  return rows.map((r) => r.city);
}

// ---------- Drivers ----------

export async function listDrivers(ds: DataSource, supplierId: string): Promise<DriverRow[]> {
  return (await ds.query(
    `SELECT dr.id, dr.name, dr.phone, dr."vehicleNo", dr.notes, dr."isActive",
            (SELECT count(*) FROM deliveries d WHERE d."driverId" = dr.id)::int AS deliveries
       FROM supplier_drivers dr
      WHERE dr."supplierId" = $1 AND dr."deletedAt" IS NULL
      ORDER BY dr."isActive" DESC, dr.name`,
    [supplierId],
  )) as DriverRow[];
}

const driverText = (d: { name: string; phone: string | null; vehicleNo: string | null }) =>
  [d.name, d.phone, d.vehicleNo].filter(Boolean).join(' · ');

export async function addDriver(
  ds: DataSource,
  input: {
    supplierId: string;
    name: string;
    phone: string | null;
    vehicleNo: string | null;
    notes: string | null;
  },
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    await lockSupplier(em, input.supplierId);
    const repo = em.getRepository(SupplierDriver);
    const d = repo.create({ ...input, isActive: true, createdBy: actor.id, updatedBy: actor.id });
    await repo.save(d);
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: input.supplierId,
      action: 'UPDATE',
      newValue: { driverAdded: driverText(d) },
    });
  });
}

export async function updateDriver(
  ds: DataSource,
  input: {
    id: string;
    name: string;
    phone: string | null;
    vehicleNo: string | null;
    notes: string | null;
    isActive: boolean;
  },
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const repo = em.getRepository(SupplierDriver);
    const d = await repo.findOne({ where: { id: input.id } });
    if (!d) throw new AppError(S.errors.driverNotFound);
    await lockSupplier(em, d.supplierId);
    const describe = () =>
      `${driverText(d)}${d.isActive ? '' : ` (${S.drivers.archived.toLowerCase()})`}`;
    const before = describe();
    const { id: _id, ...rest } = input;
    Object.assign(d, rest, { updatedBy: actor.id });
    await repo.save(d);
    if (before !== describe())
      await recordAudit(em, actor, {
        entityType: 'Supplier',
        entityId: d.supplierId,
        action: 'UPDATE',
        oldValue: { driver: before },
        newValue: { driver: describe() },
      });
  });
}

export async function deleteDriver(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const repo = em.getRepository(SupplierDriver);
    const d = await repo.findOne({ where: { id } });
    if (!d) throw new AppError(S.errors.driverNotFound);
    await lockSupplier(em, d.supplierId);
    const [{ n }] = (await em.query(
      `SELECT count(*)::int AS n FROM deliveries WHERE "driverId" = $1`,
      [id],
    )) as [{ n: number }];
    if (n > 0) throw new AppError(S.errors.driverUsed);
    await repo.softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: d.supplierId,
      action: 'UPDATE',
      oldValue: { driverRemoved: driverText(d) },
    });
  });
}

// ---------- Deliveries ----------

/** Pickers for the delivery form: suppliers with drivers, sites we supply materials to, materials. */
export async function deliveryFormOptions(ds: DataSource) {
  const suppliers = (await ds.query(
    `SELECT s.id, s."supplierNo", s.name FROM suppliers s
      WHERE s."deletedAt" IS NULL AND s.status = 'ACTIVE' ORDER BY s.name`,
  )) as { id: string; supplierNo: string; name: string }[];
  const drivers = (await ds.query(
    `SELECT id, "supplierId", name, phone, "vehicleNo" FROM supplier_drivers
      WHERE "deletedAt" IS NULL AND "isActive" ORDER BY name`,
  )) as {
    id: string;
    supplierId: string;
    name: string;
    phone: string | null;
    vehicleNo: string | null;
  }[];
  const sites = (await ds.query(
    `SELECT s.id, s."siteNo", s.name FROM sites s JOIN contract_types c ON c.id = s."contractTypeId"
      WHERE s."deletedAt" IS NULL AND s.status <> 'CANCELLED' AND c."includesMaterials"
      ORDER BY s."siteNo" DESC`,
  )) as { id: string; siteNo: string; name: string }[];
  const materials = (await ds.query(
    `SELECT id, name, unit FROM materials WHERE "deletedAt" IS NULL AND "isActive" ORDER BY "sortOrder", name`,
  )) as { id: string; name: string; unit: MaterialUnit }[];
  return {
    suppliers: suppliers.map((s) => ({
      value: s.id,
      label: `${s.name} · ${s.supplierNo}`,
      drivers: drivers
        .filter((d) => d.supplierId === s.id)
        .map((d) => ({ value: d.id, label: [d.name, d.vehicleNo].filter(Boolean).join(' · ') })),
    })),
    sites: sites.map((s) => ({ value: s.id, label: `${s.siteNo} · ${s.name}` })),
    materials: materials.map((x) => ({ value: x.id, label: x.name, unit: x.unit })),
  };
}
export type DeliveryFormOptions = Awaited<ReturnType<typeof deliveryFormOptions>>;

export async function createDelivery(
  ds: DataSource,
  input: DeliveryData,
  actor: Actor,
): Promise<{ id: string; deliveryNo: string; paymentNo: string | null }> {
  if (input.billFileId)
    await assertFilesExist(ds, [
      { id: input.billFileId, purpose: 'SUPPLIER_BILL', field: 'billFileId' },
    ]);
  return ds.transaction(async (em) => {
    const supplier = await lockSupplier(em, input.supplierId);
    const errors: Record<string, string[]> = {};
    if (supplier.status !== 'ACTIVE') errors.supplierId = [S.errors.supplierInactive];

    const [site] = (await em.query(
      `SELECT s.id, s."siteNo", s.name, s.status, c."includesMaterials", c.name AS "contractType"
         FROM sites s JOIN contract_types c ON c.id = s."contractTypeId"
        WHERE s.id = $1 AND s."deletedAt" IS NULL`,
      [input.siteId],
    )) as {
      id: string;
      siteNo: string;
      name: string;
      status: SiteStatus;
      includesMaterials: boolean;
      contractType: string;
    }[];
    if (!site) errors.siteId = [S.errors.siteNotFound];
    else if (site.status === 'CANCELLED') errors.siteId = [S.errors.siteCancelled];
    else if (!site.includesMaterials) errors.siteId = [S.errors.labourOnly(site.contractType)];

    if (input.driverId) {
      const [dr] = (await em.query(
        `SELECT 1 FROM supplier_drivers WHERE id = $1 AND "supplierId" = $2 AND "isActive" AND "deletedAt" IS NULL`,
        [input.driverId, input.supplierId],
      )) as unknown[];
      if (!dr) errors.driverId = [S.errors.driverNotTheirs];
    }

    const mats = (await em.query(
      `SELECT id, name, unit, "isActive" FROM materials WHERE id = ANY($1) AND "deletedAt" IS NULL`,
      [input.items.map((i) => i.materialId)],
    )) as { id: string; name: string; unit: MaterialUnit; isActive: boolean }[];
    const matById = new Map(mats.map((x) => [x.id, x]));
    input.items.forEach((it, i) => {
      const mat = matById.get(it.materialId);
      if (!mat || !mat.isActive) errors[`items.${i}.materialId`] = [S.errors.materialArchived];
    });

    if (input.billNo) {
      const [dup] = (await em.query(
        `SELECT "deliveryNo" FROM deliveries WHERE "supplierId" = $1 AND lower("billNo") = lower($2)
            AND status = 'RECORDED' AND "deletedAt" IS NULL`,
        [input.supplierId, input.billNo],
      )) as { deliveryNo: string }[];
      if (dup) errors.billNo = [S.errors.billNoUsed(dup.deliveryNo)];
      else {
        const [hireDup] = (await em.query(
          `SELECT "hireNo" FROM machine_hires WHERE "supplierId" = $1 AND lower("billNo") = lower($2)
              AND status = 'RECORDED' AND "deletedAt" IS NULL`,
          [input.supplierId, input.billNo],
        )) as { hireNo: string }[];
        if (hireDup) errors.billNo = [S.errors.billNoUsed(hireDup.hireNo)];
      }
    }

    const lines = input.items.map((it, i) => ({
      ...it,
      unit: matById.get(it.materialId)?.unit ?? 'PCS',
      amount: lineAmount(it.quantity, it.unitPrice),
      sortOrder: i,
    }));
    const itemsTotal = sumMoney(lines.map((l) => l.amount));
    const total = sumMoney([itemsTotal, input.transportCharge]);
    if (cmpMoney(total, '0') <= 0) errors.items = [S.errors.zeroTotal];
    if (input.paidAmount && cmpMoney(input.paidAmount, total) > 0)
      errors.paidAmount = [S.errors.paidMoreThanBill(formatLkr(total))];
    if (Object.keys(errors).length) throw new AppError(FIX, errors);

    const repo = em.getRepository(Delivery);
    const d = repo.create({
      deliveryNo: formatDeliveryNo(await nextNo(em, 'delivery_no_seq')),
      supplierId: input.supplierId,
      siteId: input.siteId,
      driverId: input.driverId,
      deliveryDate: input.deliveryDate,
      billNo: input.billNo,
      billFileId: input.billFileId,
      itemsTotal,
      transportCharge: input.transportCharge,
      total,
      notes: input.notes,
      status: 'RECORDED',
      createdBy: actor.id,
      updatedBy: actor.id,
      items: lines.map((l) =>
        Object.assign(new DeliveryItem(), {
          materialId: l.materialId,
          quantity: l.quantity,
          unit: l.unit,
          unitPrice: l.unitPrice,
          amount: l.amount,
          sortOrder: l.sortOrder,
        }),
      ),
    });
    await repo.save(d);

    const itemsText = lines
      .map(
        (l) =>
          `${matById.get(l.materialId)!.name} ${formatQty(l.quantity)} ${t.units[l.unit] ?? l.unit} × ${formatLkr(l.unitPrice)}`,
      )
      .join('; ');
    await recordAudit(em, actor, {
      entityType: 'Delivery',
      entityId: d.id,
      action: 'CREATE',
      newValue: {
        deliveryNo: d.deliveryNo,
        supplier: `${supplier.supplierNo} ${supplier.name}`,
        site: site!.siteNo,
        date: d.deliveryDate,
        billNo: d.billNo,
        items: itemsText,
        transport: d.transportCharge,
        total: d.total,
      },
    });
    const summary = `${d.deliveryNo} — ${formatLkr(d.total)} (${formatDate(d.deliveryDate)})`;
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: supplier.id,
      action: 'UPDATE',
      newValue: { deliveryRecorded: `${summary} to ${site!.siteNo}` },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: site!.id,
      action: 'UPDATE',
      newValue: { materialsDelivered: `${summary} from ${supplier.name}: ${itemsText}` },
    });

    let paymentNo: string | null = null;
    if (input.paidAmount) {
      paymentNo = await insertPayment(
        em,
        supplier,
        {
          paymentDate: input.deliveryDate,
          amount: input.paidAmount,
          method: input.paidMethod,
          referenceNo: input.paidReference,
          notes: S.paidOnDeliveryNote,
        },
        [{ deliveryId: d.id, amount: input.paidAmount, no: d.deliveryNo }],
        actor,
      );
    }
    return { id: d.id, deliveryNo: d.deliveryNo, paymentNo };
  });
}

const DELIVERY_SELECT = `
  SELECT d.id, d."deliveryNo", d."deliveryDate"::text AS "deliveryDate", d."supplierId", su."supplierNo",
         su.name AS "supplierName", d."siteId", si."siteNo", si.name AS "siteName", d."billNo",
         d."itemsTotal"::text AS "itemsTotal", d."transportCharge"::text AS "transportCharge",
         d.total::text AS total, (${PAID_SQL})::text AS paid, d.status,
         (SELECT json_agg(json_build_object('n', m.name, 'q', i.quantity::text, 'u', i.unit) ORDER BY i."sortOrder")
            FROM delivery_items i JOIN materials m ON m.id = i."materialId" WHERE i."deliveryId" = d.id) AS items
    FROM deliveries d
    JOIN suppliers su ON su.id = d."supplierId"
    JOIN sites si ON si.id = d."siteId"`;

type RawDelivery = Omit<DeliveryRow, 'balance' | 'payStatus' | 'items'> & {
  items: { n: string; q: string; u: string }[] | null;
};
function toDeliveryRow(r: RawDelivery): DeliveryRow {
  const paid = m2(r.paid);
  const total = m2(r.total);
  return {
    ...r,
    items: (r.items ?? []).map((i) => `${i.n} ${formatQty(i.q)} ${t.units[i.u] ?? i.u}`).join(', '),
    itemsTotal: m2(r.itemsTotal),
    transportCharge: m2(r.transportCharge),
    total,
    paid,
    balance: r.status === 'VOIDED' ? '0.00' : subMoney(total, paid),
    payStatus: billPayStatus(total, paid),
  };
}

const DELIVERY_SORT: Record<string, string> = {
  deliveryDate: '"deliveryDate"',
  deliveryNo: '"deliveryNo"',
  total: 'total::numeric',
};

export async function listDeliveries(
  ds: DataSource,
  q: ParsedListQuery,
): Promise<{ rows: DeliveryRow[]; total: number }> {
  const where: string[] = ['d."deletedAt" IS NULL'];
  const params: unknown[] = [];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = params.length;
    where.push(
      `(d."deliveryNo" ILIKE $${n} OR d."billNo" ILIKE $${n} OR su.name ILIKE $${n} OR su."supplierNo" ILIKE $${n}
        OR si.name ILIKE $${n} OR si."siteNo" ILIKE $${n})`,
    );
  }
  for (const [id, col] of [
    ['supplierId', 'd."supplierId"::text'],
    ['siteId', 'd."siteId"::text'],
    ['status', 'd.status::text'],
  ] as const) {
    const v = filterValues(q, id);
    if (v.length) {
      params.push(v);
      where.push(`${col} = ANY($${params.length})`);
    }
  }
  const range = dateRangeFilter(q, 'date');
  if (range.from) {
    params.push(range.from);
    where.push(`d."deliveryDate" >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    where.push(`d."deliveryDate" <= $${params.length}`);
  }
  const pay = filterValues(q, 'payStatus');
  const payConds: string[] = [];
  if (pay.includes('UNPAID')) payConds.push(`paid::numeric = 0`);
  if (pay.includes('PARTLY_PAID'))
    payConds.push(`(paid::numeric > 0 AND paid::numeric < total::numeric)`);
  if (pay.includes('PAID')) payConds.push(`paid::numeric >= total::numeric`);
  const outer = payConds.length ? `WHERE status = 'RECORDED' AND (${payConds.join(' OR ')})` : '';
  const inner = `${DELIVERY_SELECT} WHERE ${where.join(' AND ')}`;
  const order =
    q.sorting
      .filter((s) => DELIVERY_SORT[s.id])
      .map((s) => `${DELIVERY_SORT[s.id]} ${s.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || '"deliveryDate" DESC, "deliveryNo" DESC';
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM (${inner}) x ${outer}`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `SELECT * FROM (${inner}) x ${outer} ORDER BY ${order} LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as RawDelivery[];
  return { rows: rows.map(toDeliveryRow), total };
}

export async function getDelivery(ds: DataSource, id: string): Promise<DeliveryDetail | null> {
  const [row] = (await ds.query(`${DELIVERY_SELECT} WHERE d.id = $1 AND d."deletedAt" IS NULL`, [
    id,
  ])) as RawDelivery[];
  if (!row) return null;
  const d = await ds
    .getRepository(Delivery)
    .findOneOrFail({ where: { id }, relations: { driver: true } });
  const lines = (await ds.query(
    `SELECT m.name AS "materialName", i.quantity::text AS quantity, i.unit, i."unitPrice"::text AS "unitPrice", i.amount::text AS amount
       FROM delivery_items i JOIN materials m ON m.id = i."materialId"
      WHERE i."deliveryId" = $1 ORDER BY i."sortOrder"`,
    [id],
  )) as DeliveryDetail['lines'];
  const payments = (await ds.query(
    `SELECT p.id AS "paymentId", p."paymentNo", p."paymentDate"::text AS "paymentDate", p.method,
            a.amount::text AS amount, p.status
       FROM supplier_payment_allocations a JOIN supplier_payments p ON p.id = a."paymentId"
      WHERE a."deliveryId" = $1 AND p."deletedAt" IS NULL
      ORDER BY p."paymentDate", p."paymentNo"`,
    [id],
  )) as DeliveryDetail['payments'];
  return {
    ...toDeliveryRow(row),
    driver: d.driver
      ? { name: d.driver.name, phone: d.driver.phone, vehicleNo: d.driver.vehicleNo }
      : null,
    billFileId: d.billFileId,
    notes: d.notes,
    lines: lines.map((l) => ({
      ...l,
      quantity: formatQty(l.quantity),
      unitPrice: m2(l.unitPrice),
      amount: m2(l.amount),
    })),
    payments: payments.map((p) => ({ ...p, amount: m2(p.amount) })),
    voidReason: d.voidReason,
    voidedByName: d.voidedByName,
    voidedAt: d.voidedAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
  };
}

export async function voidDelivery(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const d = await em.getRepository(Delivery).findOne({ where: { id } });
    if (!d) throw new AppError(S.errors.deliveryNotFound);
    await lockSupplier(em, d.supplierId);
    const fresh = await em.getRepository(Delivery).findOneOrFail({ where: { id } });
    if (fresh.status === 'VOIDED') throw new AppError(S.errors.alreadyVoided);
    const [{ n }] = (await em.query(
      `SELECT count(*)::int AS n FROM supplier_payment_allocations a JOIN supplier_payments p ON p.id = a."paymentId"
        WHERE a."deliveryId" = $1 AND p.status = 'RECORDED' AND p."deletedAt" IS NULL`,
      [id],
    )) as [{ n: number }];
    if (n > 0) throw new AppError(S.errors.deliveryHasPayments);
    await em.getRepository(Delivery).update(id, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    const text = `${d.deliveryNo} — ${formatLkr(d.total)}: ${reason}`;
    await recordAudit(em, actor, {
      entityType: 'Delivery',
      entityId: id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: d.supplierId,
      action: 'UPDATE',
      newValue: { deliveryVoided: text },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: d.siteId,
      action: 'UPDATE',
      newValue: { deliveryVoided: text },
    });
  });
}

// ---------- Supplier payments ----------

/**
 * A supplier's bills with something left to pay, oldest first: deliveries, and machine hires with
 * a balance so far (a hire's balance grows as days are ticked or days pass).
 */
export async function unpaidBills(
  db: Db,
  supplierId: string,
  day: string = colomboToday(),
): Promise<UnpaidBill[]> {
  const deliveries = (await db.query(
    `SELECT * FROM (
       SELECT d.id, d."deliveryNo" AS no, d."deliveryDate"::text AS date, d."billNo", si."siteNo",
              d.total::text AS total, (${PAID_SQL})::text AS paid
         FROM deliveries d JOIN sites si ON si.id = d."siteId"
        WHERE d."supplierId" = $1 AND d.status = 'RECORDED' AND d."deletedAt" IS NULL) x
      WHERE paid::numeric < total::numeric`,
    [supplierId],
  )) as Omit<UnpaidBill, 'balance' | 'kind'>[];
  const hires = (await db.query(
    `SELECT * FROM (
       SELECT h.id, h."hireNo" AS no, h."fromDate"::text AS date, h."billNo", si."siteNo",
              (${hireChargeSql('h', day)})::text AS total, (${hirePaidSql('h')})::text AS paid
         FROM machine_hires h JOIN sites si ON si.id = h."siteId"
        WHERE h."supplierId" = $1 AND h.status = 'RECORDED' AND h."deletedAt" IS NULL) x
      WHERE paid::numeric < total::numeric`,
    [supplierId],
  )) as Omit<UnpaidBill, 'balance' | 'kind'>[];
  const bills = [
    ...deliveries.map((r) => ({ ...r, kind: 'DELIVERY' as const })),
    ...hires.map((r) => ({ ...r, kind: 'HIRE' as const })),
  ];
  return oldestBillsFirst(bills).map((r) => ({
    ...r,
    total: m2(r.total),
    paid: m2(r.paid),
    balance: subMoney(m2(r.total), m2(r.paid)),
  }));
}

/** What every supplier is owed (bills so far minus payments) and how many suppliers are owed. */
export async function supplierOwedTotals(
  db: Db,
  day: string = colomboToday(),
): Promise<{ owed: string; suppliers: number }> {
  const [row] = (await db.query(
    `SELECT COALESCE(SUM(x.owed), 0)::text AS owed, count(*) FILTER (WHERE x.owed > 0)::int AS suppliers FROM (
       SELECT ${billedSql('su', day)}
            - COALESCE((SELECT SUM(p.amount) FROM supplier_payments p
                         WHERE p."supplierId" = su.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0) AS owed
         FROM suppliers su WHERE su."deletedAt" IS NULL) x`,
  )) as { owed: string; suppliers: number }[];
  return { owed: m2(row?.owed), suppliers: row?.suppliers ?? 0 };
}

async function insertPayment(
  em: EntityManager,
  supplier: { id: string; supplierNo: string; name: string },
  p: {
    paymentDate: string;
    amount: string;
    method: PaymentMethod;
    referenceNo: string | null;
    notes: string | null;
  },
  allocations: { deliveryId?: string; hireId?: string; amount: string; no: string }[],
  actor: Actor,
): Promise<string> {
  const repo = em.getRepository(SupplierPayment);
  const row = repo.create({
    paymentNo: formatSupplierPaymentNo(await nextNo(em, 'supplier_payment_no_seq')),
    supplierId: supplier.id,
    ...p,
    status: 'RECORDED',
    createdBy: actor.id,
    updatedBy: actor.id,
    allocations: allocations.map((a) =>
      Object.assign(new SupplierPaymentAllocation(), {
        deliveryId: a.deliveryId ?? null,
        hireId: a.hireId ?? null,
        amount: a.amount,
      }),
    ),
  });
  await repo.save(row);
  const bills = allocations.map((a) => `${a.no} ${formatLkr(a.amount)}`).join(', ');
  await recordAudit(em, actor, {
    entityType: 'SupplierPayment',
    entityId: row.id,
    action: 'CREATE',
    newValue: {
      paymentNo: row.paymentNo,
      supplier: `${supplier.supplierNo} ${supplier.name}`,
      date: row.paymentDate,
      amount: row.amount,
      method: row.method,
      bills,
    },
  });
  await recordAudit(em, actor, {
    entityType: 'Supplier',
    entityId: supplier.id,
    action: 'UPDATE',
    newValue: { paymentMade: `${row.paymentNo} — ${formatLkr(row.amount)} (${bills})` },
  });
  return row.paymentNo;
}

export async function recordSupplierPayment(
  ds: DataSource,
  input: SupplierPaymentData,
  actor: Actor,
): Promise<{ paymentNo: string }> {
  return ds.transaction(async (em) => {
    const supplier = await lockSupplier(em, input.supplierId);
    // Lock order: the supplier, then its hires in id order. The balances below are worked out
    // after the locks, so a day ticked a moment ago is counted.
    await em.query(
      `SELECT id FROM machine_hires WHERE "supplierId" = $1 AND status = 'RECORDED' AND "deletedAt" IS NULL
        ORDER BY id FOR UPDATE`,
      [supplier.id],
    );
    const open = new Map((await unpaidBills(em, supplier.id)).map((b) => [`${b.kind}:${b.id}`, b]));
    const errors: Record<string, string[]> = {};
    const allocs = input.allocations.map((a) => {
      const bill = open.get(a.hireId ? `HIRE:${a.hireId}` : `DELIVERY:${a.deliveryId}`);
      if (!bill) errors[`allocations.${a.row}.amount`] = [S.errors.billNotOpen];
      else if (cmpMoney(a.amount, bill.balance) > 0)
        errors[`allocations.${a.row}.amount`] = [S.errors.moreThanBill(formatLkr(bill.balance))];
      return { deliveryId: a.deliveryId, hireId: a.hireId, amount: a.amount, no: bill?.no ?? '' };
    });
    if (Object.keys(errors).length) throw new AppError(FIX, errors);
    const { allocations: _a, supplierId: _s, ...p } = input;
    return { paymentNo: await insertPayment(em, supplier, p, allocs, actor) };
  });
}

export async function voidSupplierPayment(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const p = await em.getRepository(SupplierPayment).findOne({ where: { id } });
    if (!p) throw new AppError(S.errors.paymentNotFound);
    await lockSupplier(em, p.supplierId);
    const fresh = await em.getRepository(SupplierPayment).findOneOrFail({ where: { id } });
    if (fresh.status === 'VOIDED') throw new AppError(S.errors.alreadyVoided);
    await em.getRepository(SupplierPayment).update(id, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    await recordAudit(em, actor, {
      entityType: 'SupplierPayment',
      entityId: id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: p.supplierId,
      action: 'UPDATE',
      newValue: { paymentVoided: `${p.paymentNo} — ${formatLkr(p.amount)}: ${reason}` },
    });
  });
}

export async function listSupplierPayments(
  ds: DataSource,
  supplierId: string,
): Promise<SupplierPaymentRow[]> {
  const rows = (await ds.query(
    `SELECT p.id, p."paymentNo", p."paymentDate"::text AS "paymentDate", p.amount::text AS amount, p.method,
            p."referenceNo", p.notes, p.status, p."voidReason",
            (SELECT string_agg(COALESCE(d."deliveryNo", h."hireNo"), ', '
                               ORDER BY COALESCE(d."deliveryDate", h."fromDate"), COALESCE(d."deliveryNo", h."hireNo"))
               FROM supplier_payment_allocations a
               LEFT JOIN deliveries d ON d.id = a."deliveryId"
               LEFT JOIN machine_hires h ON h.id = a."hireId"
              WHERE a."paymentId" = p.id) AS bills
       FROM supplier_payments p
      WHERE p."supplierId" = $1 AND p."deletedAt" IS NULL
      ORDER BY p."paymentDate" DESC, p."paymentNo" DESC`,
    [supplierId],
  )) as SupplierPaymentRow[];
  return rows.map((r) => ({ ...r, amount: m2(r.amount), bills: r.bills ?? '' }));
}

// ---------- Site materials ----------

export interface SiteMaterials {
  totals: { materials: string; transport: string; total: string; paid: string; owed: string };
  byMaterial: {
    materialId: string;
    name: string;
    unit: MaterialUnit;
    quantity: string;
    amount: string;
  }[];
  bySupplier: {
    supplierId: string;
    supplierNo: string;
    name: string;
    total: string;
    paid: string;
    owed: string;
  }[];
  includesMaterials: boolean;
}

export async function siteMaterials(ds: DataSource, siteId: string): Promise<SiteMaterials> {
  const [flag] = (await ds.query(
    `SELECT c."includesMaterials" FROM sites s JOIN contract_types c ON c.id = s."contractTypeId" WHERE s.id = $1`,
    [siteId],
  )) as { includesMaterials: boolean }[];
  const byMaterial = (await ds.query(
    `SELECT i."materialId", m.name, i.unit, SUM(i.quantity)::text AS quantity, SUM(i.amount)::text AS amount
       FROM delivery_items i
       JOIN deliveries d ON d.id = i."deliveryId"
       JOIN materials m ON m.id = i."materialId"
      WHERE d."siteId" = $1 AND d.status = 'RECORDED' AND d."deletedAt" IS NULL
      GROUP BY i."materialId", m.name, i.unit, m."sortOrder"
      ORDER BY m."sortOrder", m.name`,
    [siteId],
  )) as SiteMaterials['byMaterial'];
  const bySupplier = (await ds.query(
    `SELECT su.id AS "supplierId", su."supplierNo", su.name, SUM(d.total)::text AS total, SUM(${PAID_SQL})::text AS paid
       FROM deliveries d JOIN suppliers su ON su.id = d."supplierId"
      WHERE d."siteId" = $1 AND d.status = 'RECORDED' AND d."deletedAt" IS NULL
      GROUP BY su.id ORDER BY SUM(d.total) DESC`,
    [siteId],
  )) as Omit<SiteMaterials['bySupplier'][number], 'owed'>[];
  const [tot] = (await ds.query(
    `SELECT COALESCE(SUM(d."itemsTotal"), 0)::text AS materials, COALESCE(SUM(d."transportCharge"), 0)::text AS transport
       FROM deliveries d WHERE d."siteId" = $1 AND d.status = 'RECORDED' AND d."deletedAt" IS NULL`,
    [siteId],
  )) as { materials: string; transport: string }[];
  const suppliers = bySupplier.map((s) => ({
    ...s,
    total: m2(s.total),
    paid: m2(s.paid),
    owed: subMoney(m2(s.total), m2(s.paid)),
  }));
  const total = sumMoney([tot!.materials, tot!.transport]);
  const paid = sumMoney(suppliers.map((s) => s.paid));
  return {
    totals: {
      materials: m2(tot!.materials),
      transport: m2(tot!.transport),
      total,
      paid,
      owed: subMoney(total, paid),
    },
    byMaterial: byMaterial.map((x) => ({
      ...x,
      quantity: formatQty(x.quantity),
      amount: m2(x.amount),
    })),
    bySupplier: suppliers,
    includesMaterials: flag?.includesMaterials ?? false,
  };
}

/** Supplier and site lists for the deliveries filter panel (archived ones included). */
export async function deliveryFilterOptions(ds: DataSource) {
  const suppliers = (await ds.query(
    `SELECT id AS value, name || ' · ' || "supplierNo" AS label FROM suppliers
      WHERE "deletedAt" IS NULL ORDER BY name`,
  )) as { value: string; label: string }[];
  const sites = (await ds.query(
    `SELECT s.id AS value, s."siteNo" || ' · ' || s.name AS label
       FROM sites s JOIN contract_types c ON c.id = s."contractTypeId"
      WHERE s."deletedAt" IS NULL
        AND (c."includesMaterials" OR EXISTS (SELECT 1 FROM deliveries d WHERE d."siteId" = s.id))
      ORDER BY s."siteNo" DESC`,
  )) as { value: string; label: string }[];
  return { suppliers, sites };
}
