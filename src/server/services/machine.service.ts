import 'server-only';
import Decimal from 'decimal.js';
import { LessThanOrEqual, type DataSource, type EntityManager } from 'typeorm';
import {
  allowedNextStatuses,
  formatMachineNo,
  isInService,
  type LocationType,
  type MachineStatus,
  type MaintenanceType,
  type MeterUnit,
  FINISHED_SITE_STATUSES,
  isWaitingToReturn,
} from '@/lib/machines';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { sumMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { listQuerySchema, type ListQuery, type ListResult } from '@/lib/validation/list-query';
import type {
  CreateMachineData,
  MaintenanceData,
  MoveMachineData,
  StatusChangeData,
  UpdateMachineData,
} from '@/lib/validation/machine';
import { AppError } from '@/server/auth/errors';
import {
  Employee,
  Machine,
  MachineCategory,
  MachineMaintenance,
  MachineMovement,
  MachineStatusEvent,
  Site,
} from '@/server/entities';
import { diff, getEntityHistory, recordAudit, type HistoryEntry } from './audit.service';
import { assertFilesExist } from './file.service';
import { applyPaging, applySorting, filterValues, likePattern } from './list-helpers';
import type { Actor } from './types';

const FIX = 'Please fix the highlighted fields.';
const STORE = t.machines.store;
const OPEN_SITE_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD'];

// ---------- Shapes sent to the UI ----------

export interface MachineRow {
  id: string;
  machineNo: string;
  name: string;
  categoryName: string;
  brand: string | null;
  model: string | null;
  registrationNo: string | null;
  serialNo: string | null;
  status: MachineStatus;
  locationType: LocationType;
  siteId: string | null;
  siteNo: string | null;
  siteName: string | null;
  meterUnit: MeterUnit;
  meterReading: string | null;
  nextServiceDate: string | null;
  nextServiceMeter: string | null;
  /** Service date within 7 days (or past), or meter at/over the next-service reading. */
  serviceDue: boolean;
  /** On a completed or cancelled site, not yet brought back. */
  waitingToReturn: boolean;
  purchasePrice: string | null;
  photoFileId: string | null;
}

export interface MovementView {
  id: string;
  movedOn: string;
  from: string | null;
  to: string;
  movedBy: string | null;
  reason: string | null;
  recordedBy: string | null;
  toSiteId: string | null;
}

export interface MaintenanceView {
  id: string;
  date: string;
  type: MaintenanceType;
  description: string;
  cost: string;
  vendor: string | null;
  meterReading: string | null;
  nextServiceDate: string | null;
  nextServiceMeter: string | null;
  billFileId: string | null;
  recordedBy: string | null;
  /** The site that pays for it (null: none). */
  siteId: string | null;
  chargedTo: string | null;
}

export interface StatusEventView {
  id: string;
  date: string;
  fromStatus: MachineStatus | null;
  toStatus: MachineStatus;
  reason: string | null;
  lastSeen: string | null;
  disposalValue: string | null;
  recordedBy: string | null;
}

export interface MachineDetail extends MachineRow {
  categoryId: string;
  purchaseDate: string | null;
  purchasedFrom: string | null;
  purchaseLocation: string | null;
  warrantyUntil: string | null;
  conditionNotes: string | null;
  photoFileIds: string[];
  notes: string | null;
  createdAt: string;
  /** The site charged with the full purchase price (Machine purchase in its costs). */
  chargeSiteId: string | null;
  chargedTo: string | null;
  costs: { purchase: string; maintenance: string; total: string };
  movements: MovementView[];
  maintenance: MaintenanceView[];
  statusEvents: StatusEventView[];
}

// ---------- Helpers ----------

const siteLabel = (s: { siteNo: string; name: string } | null | undefined) =>
  s ? `${s.siteNo} · ${s.name}` : '';
const placeLabel = (
  type: LocationType | null,
  site: { siteNo: string; name: string } | null | undefined,
): string | null => (type === null ? null : type === 'STORE' ? STORE : siteLabel(site));

function serviceDue(
  m: Pick<Machine, 'nextServiceDate' | 'nextServiceMeter' | 'meterReading' | 'status'>,
): boolean {
  if (!isInService(m.status)) return false;
  const soon = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Colombo',
  });
  if (m.nextServiceDate && m.nextServiceDate <= soon) return true;
  return !!(
    m.nextServiceMeter &&
    m.meterReading &&
    new Decimal(m.meterReading).gte(m.nextServiceMeter)
  );
}

function toRow(m: Machine): MachineRow {
  return {
    id: m.id,
    machineNo: m.machineNo,
    name: m.name,
    categoryName: m.category?.name ?? '',
    brand: m.brand,
    model: m.model,
    registrationNo: m.registrationNo,
    serialNo: m.serialNo,
    status: m.status,
    locationType: m.locationType,
    siteId: m.siteId,
    siteNo: m.site?.siteNo ?? null,
    siteName: m.site?.name ?? null,
    meterUnit: m.meterUnit,
    meterReading: m.meterReading,
    nextServiceDate: m.nextServiceDate,
    nextServiceMeter: m.nextServiceMeter,
    serviceDue: serviceDue(m),
    waitingToReturn: isWaitingToReturn({
      locationType: m.locationType,
      status: m.status,
      siteStatus: m.site?.status,
    }),
    purchasePrice: m.purchasePrice,
    photoFileId: m.photoFileIds[0] ?? null,
  };
}

async function userNames(
  ds: DataSource | EntityManager,
  ids: (string | null)[],
): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (!list.length) return new Map();
  const rows: { id: string; fullName: string }[] = await ds.query(
    `SELECT id, "fullName" FROM users WHERE id = ANY($1)`,
    [list],
  );
  return new Map(rows.map((r) => [r.id, r.fullName]));
}

async function lockMachine(em: EntityManager, id: string): Promise<Machine> {
  await em.query(`SELECT 1 FROM machines WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`, [id]);
  const m = await em
    .getRepository(Machine)
    .findOne({ where: { id }, relations: { site: true, category: true } });
  if (!m) throw new AppError('Machine not found.');
  return m;
}

/** The site must exist and still be running (not completed or cancelled). */
async function openSite(em: EntityManager, siteId: string, field: string): Promise<Site> {
  // Locked so a site can't be finished while a machine is being moved onto it.
  const site = await em
    .getRepository(Site)
    .findOne({ where: { id: siteId }, lock: { mode: 'pessimistic_write' } });
  if (!site) throw new AppError(FIX, { [field]: ['Choose a site'] });
  if (!OPEN_SITE_STATUSES.includes(site.status)) {
    throw new AppError(FIX, {
      [field]: [
        `${site.siteNo} is ${t.sites.statuses[site.status].toLowerCase()}. Machines can only go to running sites.`,
      ],
    });
  }
  return site;
}

/** A repair can only be charged to a site the machine had reached by the repair date. */
async function visitedSite(
  em: EntityManager,
  machineId: string,
  siteId: string,
  date: string,
): Promise<Site> {
  const visit = await em.getRepository(MachineMovement).findOne({
    where: { machineId, toSiteId: siteId, movedOn: LessThanOrEqual(date) },
    relations: { toSite: true },
  });
  if (!visit?.toSite) throw new AppError(FIX, { siteId: [t.machines.maintenance.notOnSite] });
  return visit.toSite;
}

function isUniqueViolation(err: unknown): string | null {
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === '23505'
  ) {
    const c = (err as { constraint?: string }).constraint ?? '';
    return c.includes('registration')
      ? 'registrationNo'
      : c.includes('serial')
        ? 'serialNo'
        : 'name';
  }
  return null;
}

async function assertIdsFree(
  em: EntityManager,
  input: { serialNo: string | null; registrationNo: string | null },
  exceptId?: string,
) {
  const errors: Record<string, string[]> = {};
  for (const [field, value, label] of [
    ['serialNo', input.serialNo, 'serial number'],
    ['registrationNo', input.registrationNo, 'registration number'],
  ] as const) {
    if (!value) continue;
    const qb = em
      .getRepository(Machine)
      .createQueryBuilder('m')
      .where(`m.${field} = :v`, { v: value });
    if (exceptId) qb.andWhere('m.id <> :id', { id: exceptId });
    const clash = await qb.getOne();
    if (clash)
      errors[field] = [`This ${label} already belongs to ${clash.machineNo} (${clash.name})`];
  }
  if (Object.keys(errors).length) throw new AppError(FIX, errors);
}

async function activeCategory(
  em: EntityManager,
  id: string,
  currentId?: string,
): Promise<MachineCategory> {
  const c = await em.getRepository(MachineCategory).findOne({ where: { id } });
  if (!c || (!c.isActive && c.id !== currentId))
    throw new AppError(FIX, { categoryId: ['Choose an active category'] });
  return c;
}

// ---------- Queries ----------

const SORTABLE: Record<string, string> = {
  machineNo: 'm.machineNo',
  name: 'm.name',
  categoryName: 'c.name',
  status: 'm.status',
  nextServiceDate: 'm.nextServiceDate',
  purchasePrice: 'm.purchasePrice',
};

export async function listMachines(
  ds: DataSource,
  raw: ListQuery,
  opts: { siteId?: string } = {},
): Promise<ListResult<MachineRow>> {
  const q = listQuerySchema.parse(raw);
  const qb = ds
    .getRepository(Machine)
    .createQueryBuilder('m')
    .innerJoinAndSelect('m.category', 'c')
    .leftJoinAndSelect('m.site', 's');
  if (opts.siteId)
    qb.andWhere(
      `m.locationType = 'SITE' AND m.siteId = :sid AND m.status NOT IN ('LOST', 'DISPOSED')`,
      { sid: opts.siteId },
    );
  if (q.globalFilter) {
    qb.andWhere(
      `(m.machineNo ILIKE :s OR m.name ILIKE :s OR m.brand ILIKE :s OR m.model ILIKE :s OR m.serialNo ILIKE :s
        OR m.registrationNo ILIKE :r OR s.siteNo ILIKE :s OR s.name ILIKE :s)`,
      {
        s: likePattern(q.globalFilter),
        r: likePattern(q.globalFilter.replace(/[\s-]+/g, '').toUpperCase()),
      },
    );
  }
  const cats = filterValues(q, 'categoryId');
  if (cats.length) qb.andWhere('m.categoryId IN (:...cats)', { cats });
  const statuses = filterValues(q, 'status');
  if (statuses.length) qb.andWhere('m.status IN (:...statuses)', { statuses });
  const units = filterValues(q, 'meterUnit');
  if (units.length) qb.andWhere('m.meterUnit IN (:...units)', { units });
  const locs = filterValues(q, 'location');
  if (locs.length) {
    const siteIds = locs.filter((l) => l !== 'STORE');
    const parts: string[] = [];
    if (locs.includes('STORE')) parts.push(`m.locationType = 'STORE'`);
    if (siteIds.length) parts.push(`m.siteId IN (:...siteIds)`);
    qb.andWhere(`(${parts.join(' OR ')})`, { siteIds });
  }
  if (filterValues(q, 'serviceDue').includes('true')) {
    qb.andWhere(
      `m.status IN ('WORKING', 'UNDER_REPAIR', 'BROKEN') AND (m.nextServiceDate <= :soon OR (m.nextServiceMeter IS NOT NULL AND m.meterReading >= m.nextServiceMeter))`,
      {
        soon: new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Colombo',
        }),
      },
    );
  }
  if (filterValues(q, 'waitingToReturn').includes('true')) {
    qb.andWhere(
      `m.locationType = 'SITE' AND m.status IN ('WORKING', 'UNDER_REPAIR', 'BROKEN') AND s.status IN (:...finished)`,
      { finished: FINISHED_SITE_STATUSES },
    );
  }
  applySorting(qb, q.sorting, SORTABLE, { column: 'm.machineNo', desc: true });
  applyPaging(qb, q);
  const [rows, total] = await qb.getManyAndCount();
  return { rows: rows.map(toRow), total };
}

export async function getMachine(ds: DataSource, id: string): Promise<MachineDetail | null> {
  const m = await ds
    .getRepository(Machine)
    .findOne({ where: { id }, relations: { site: true, category: true, chargeSite: true } });
  if (!m) return null;
  const [movements, maintenance, events] = await Promise.all([
    ds.getRepository(MachineMovement).find({
      where: { machineId: id },
      relations: { fromSite: true, toSite: true, movedByEmployee: true },
      order: { movedOn: 'DESC', createdAt: 'DESC' },
    }),
    ds.getRepository(MachineMaintenance).find({
      where: { machineId: id },
      relations: { site: true },
      order: { date: 'DESC', createdAt: 'DESC' },
    }),
    ds
      .getRepository(MachineStatusEvent)
      .find({ where: { machineId: id }, order: { date: 'DESC', createdAt: 'DESC' } }),
  ]);
  const names = await userNames(
    ds,
    [...movements, ...maintenance, ...events].map((x) => x.createdBy),
  );
  const maintenanceTotal = sumMoney(maintenance.map((x) => x.cost));
  return {
    ...toRow(m),
    categoryId: m.categoryId,
    purchaseDate: m.purchaseDate,
    purchasedFrom: m.purchasedFrom,
    purchaseLocation: m.purchaseLocation,
    warrantyUntil: m.warrantyUntil,
    conditionNotes: m.conditionNotes,
    photoFileIds: m.photoFileIds,
    notes: m.notes,
    createdAt: m.createdAt.toISOString(),
    chargeSiteId: m.chargeSiteId,
    chargedTo: m.chargeSite ? siteLabel(m.chargeSite) : null,
    costs: {
      purchase: sumMoney([m.purchasePrice]),
      maintenance: maintenanceTotal,
      total: sumMoney([m.purchasePrice, maintenanceTotal]),
    },
    movements: movements.map((mv) => ({
      id: mv.id,
      movedOn: mv.movedOn,
      from: placeLabel(mv.fromType, mv.fromSite),
      to: placeLabel(mv.toType, mv.toSite)!,
      toSiteId: mv.toSiteId,
      movedBy: mv.movedByEmployee
        ? `${mv.movedByEmployee.firstName} ${mv.movedByEmployee.lastName} (${mv.movedByEmployee.employeeNo})`
        : null,
      reason: mv.reason,
      recordedBy: mv.createdBy ? (names.get(mv.createdBy) ?? null) : null,
    })),
    maintenance: maintenance.map((x) => ({
      id: x.id,
      date: x.date,
      type: x.type,
      description: x.description,
      cost: x.cost,
      vendor: x.vendor,
      meterReading: x.meterReading,
      nextServiceDate: x.nextServiceDate,
      nextServiceMeter: x.nextServiceMeter,
      billFileId: x.billFileId,
      siteId: x.siteId,
      chargedTo: x.site ? siteLabel(x.site) : null,
      recordedBy: x.createdBy ? (names.get(x.createdBy) ?? null) : null,
    })),
    statusEvents: events.map((e) => ({
      id: e.id,
      date: e.date,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      reason: e.reason,
      lastSeen: e.lastSeen,
      disposalValue: e.disposalValue,
      recordedBy: e.createdBy ? (names.get(e.createdBy) ?? null) : null,
    })),
  };
}

export function getMachineHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  return getEntityHistory(ds, 'Machine', id);
}

export interface MachineFormOptions {
  categories: { value: string; label: string }[];
  /** Running sites (machines can only go to these). */
  sites: { value: string; label: string }[];
  /** All sites, for filters. */
  allSites: { value: string; label: string }[];
  /** Sites a purchase can be charged to: not cancelled (the current one is kept on edit). */
  chargeSites: { value: string; label: string }[];
  employees: { value: string; label: string }[];
}

export async function machineFormOptions(
  ds: DataSource,
  currentCategoryId?: string,
  currentChargeSiteId?: string | null,
): Promise<MachineFormOptions> {
  const [categories, sites, employees] = await Promise.all([
    ds.query(
      `SELECT id, name FROM machine_categories WHERE "deletedAt" IS NULL AND ("isActive" OR id = $1) ORDER BY "sortOrder", name`,
      [currentCategoryId ?? null],
    ) as Promise<{ id: string; name: string }[]>,
    ds.query(
      `SELECT id, "siteNo", name, status FROM sites WHERE "deletedAt" IS NULL ORDER BY "siteNo" DESC`,
    ) as Promise<{ id: string; siteNo: string; name: string; status: string }[]>,
    ds.query(
      `SELECT e.id, e."employeeNo", e."firstName", e."lastName", t.name AS type FROM employees e
         JOIN employee_types t ON t.id = e."primaryTypeId"
        WHERE e."deletedAt" IS NULL AND e.status = 'ACTIVE' ORDER BY e."firstName", e."lastName"`,
    ) as Promise<
      { id: string; employeeNo: string; firstName: string; lastName: string; type: string }[]
    >,
  ]);
  return {
    categories: categories.map((c) => ({ value: c.id, label: c.name })),
    sites: sites
      .filter((s) => OPEN_SITE_STATUSES.includes(s.status))
      .map((s) => ({ value: s.id, label: siteLabel(s) })),
    allSites: sites.map((s) => ({ value: s.id, label: siteLabel(s) })),
    chargeSites: sites
      .filter((s) => s.status !== 'CANCELLED' || s.id === currentChargeSiteId)
      .map((s) => ({ value: s.id, label: siteLabel(s) })),
    employees: employees.map((e) => ({
      value: e.id,
      label: `${e.firstName} ${e.lastName} · ${e.type} (${e.employeeNo})`,
    })),
  };
}

// ---------- Commands ----------

function snapshot(
  m: Machine,
  categoryName: string,
  chargedTo: string | null = null,
): Record<string, unknown> {
  return {
    name: m.name,
    category: categoryName,
    brand: m.brand,
    model: m.model,
    serialNo: m.serialNo,
    registrationNo: m.registrationNo,
    purchaseDate: m.purchaseDate,
    purchasePrice: m.purchasePrice,
    purchaseChargedTo: chargedTo,
    purchasedFrom: m.purchasedFrom,
    purchaseLocation: m.purchaseLocation,
    warrantyUntil: m.warrantyUntil,
    meterUnit: m.meterUnit,
    meterReading: m.meterReading,
    conditionNotes: m.conditionNotes,
    photos: m.photoFileIds.length,
    notes: m.notes,
  };
}

function applyDetails(m: Machine, input: Omit<UpdateMachineData, 'id'> | CreateMachineData): void {
  Object.assign(m, {
    name: input.name,
    categoryId: input.categoryId,
    brand: input.brand,
    model: input.model,
    serialNo: input.serialNo,
    registrationNo: input.registrationNo,
    purchaseDate: input.purchaseDate,
    purchasePrice: input.purchasePrice,
    chargeSiteId: input.chargeSiteId,
    purchasedFrom: input.purchasedFrom,
    purchaseLocation: input.purchaseLocation,
    warrantyUntil: input.warrantyUntil,
    meterUnit: input.meterUnit,
    meterReading: input.meterReading,
    conditionNotes: input.conditionNotes,
    photoFileIds: input.photoFileIds,
    notes: input.notes,
  });
}

/**
 * The site that pays a machine's purchase price. Locked, so it can't be cancelled or deleted while
 * the charge is being saved. A cancelled site is refused unless it is already the one charged.
 */
async function chargeSite(
  em: EntityManager,
  siteId: string | null,
  current: string | null,
): Promise<{ id: string; siteNo: string } | null> {
  if (!siteId) return null;
  const [site] = (await em.query(
    `SELECT id, "siteNo", name, status FROM sites WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
    [siteId],
  )) as { id: string; siteNo: string; name: string; status: string }[];
  if (!site) throw new AppError(FIX, { chargeSiteId: [t.machines.errors.chargeSiteNotFound] });
  if (site.status === 'CANCELLED' && siteId !== current)
    throw new AppError(FIX, {
      chargeSiteId: [t.machines.errors.chargeSiteCancelled(site.siteNo)],
    });
  return site;
}

async function chargeSiteNo(em: EntityManager, siteId: string | null): Promise<string | null> {
  if (!siteId) return null;
  const [s] = (await em.query(`SELECT "siteNo" FROM sites WHERE id = $1`, [siteId])) as {
    siteNo: string;
  }[];
  return s?.siteNo ?? null;
}

/**
 * A purchase charge changes a site's cost by up to the full price, so each site it arrives at or
 * leaves (or whose charge changes price) gets a history line.
 */
async function auditPurchaseCharge(
  em: EntityManager,
  actor: Actor,
  machine: { machineNo: string; name: string },
  before: { siteId: string | null; price: string | null },
  after: { siteId: string | null; price: string | null },
): Promise<void> {
  if (before.siteId === after.siteId && (!after.siteId || before.price === after.price)) return;
  const text = (price: string | null) =>
    `${machine.machineNo} ${machine.name} — ${price ? formatLkr(price) : ''}`;
  const site = (id: string, oldValue: string | null, newValue: string | null) =>
    recordAudit(em, actor, {
      entityType: 'Site',
      entityId: id,
      action: 'UPDATE',
      oldValue: { machinePurchase: oldValue },
      newValue: { machinePurchase: newValue },
    });
  if (before.siteId && before.siteId === after.siteId)
    return site(before.siteId, text(before.price), text(after.price));
  if (before.siteId) await site(before.siteId, text(before.price), null);
  if (after.siteId) await site(after.siteId, null, text(after.price));
}

const photoRefs = (ids: string[]) =>
  ids.map((id, i) => ({ id, purpose: 'MACHINE_PHOTO' as const, field: `photoFileIds.${i}` }));

export async function createMachine(
  ds: DataSource,
  input: CreateMachineData,
  actor: Actor,
): Promise<{ id: string; machineNo: string }> {
  await assertFilesExist(ds, photoRefs(input.photoFileIds));
  if (input.purchaseDate && input.startDate < input.purchaseDate) {
    throw new AppError(FIX, { startDate: ['Cannot be before the purchase date'] });
  }
  try {
    return await ds.transaction(async (em) => {
      const category = await activeCategory(em, input.categoryId);
      await assertIdsFree(em, input);
      const site = input.siteId ? await openSite(em, input.siteId, 'siteId') : null;
      const charged = await chargeSite(em, input.chargeSiteId, null);
      const [{ n }] = (await em.query(`SELECT nextval('machine_no_seq')::int AS n`)) as [
        { n: number },
      ];
      const repo = em.getRepository(Machine);
      const m = repo.create({
        machineNo: formatMachineNo(n),
        status: input.status,
        locationType: input.locationType,
        siteId: input.siteId,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      applyDetails(m, input);
      await repo.save(m);
      await em.getRepository(MachineMovement).save(
        em.getRepository(MachineMovement).create({
          machineId: m.id,
          movedOn: input.startDate,
          fromType: null,
          fromSiteId: null,
          toType: input.locationType,
          toSiteId: input.siteId,
          reason: t.machines.firstLocation,
          createdBy: actor.id,
          updatedBy: actor.id,
        }),
      );
      await em.getRepository(MachineStatusEvent).save(
        em.getRepository(MachineStatusEvent).create({
          machineId: m.id,
          date: input.startDate,
          fromStatus: null,
          toStatus: input.status,
          reason: t.machines.added,
          createdBy: actor.id,
          updatedBy: actor.id,
        }),
      );
      await recordAudit(em, actor, {
        entityType: 'Machine',
        entityId: m.id,
        action: 'CREATE',
        newValue: {
          ...snapshot(m, category.name, charged?.siteNo ?? null),
          status: m.status,
          location: placeLabel(m.locationType, site),
        },
      });
      await auditPurchaseCharge(
        em,
        actor,
        m,
        { siteId: null, price: null },
        { siteId: m.chargeSiteId, price: m.purchasePrice },
      );
      return { id: m.id, machineNo: m.machineNo };
    });
  } catch (err) {
    const field = isUniqueViolation(err);
    if (field)
      throw new AppError(FIX, { [field]: ['This is already registered to another machine'] });
    throw err;
  }
}

export async function updateMachine(
  ds: DataSource,
  id: string,
  input: Omit<UpdateMachineData, 'id'>,
  actor: Actor,
): Promise<void> {
  await assertFilesExist(ds, photoRefs(input.photoFileIds));
  try {
    await ds.transaction(async (em) => {
      const m = await lockMachine(em, id);
      const wasCharged = { siteId: m.chargeSiteId, price: m.purchasePrice };
      const beforeCharged = await chargeSiteNo(em, m.chargeSiteId);
      const before = snapshot(m, m.category.name, beforeCharged);
      const charged = await chargeSite(em, input.chargeSiteId, m.chargeSiteId);
      const category = await activeCategory(em, input.categoryId, m.categoryId);
      await assertIdsFree(em, input, m.id);
      if (
        m.meterReading &&
        input.meterUnit === m.meterUnit &&
        input.meterReading &&
        new Decimal(input.meterReading).lt(m.meterReading)
      ) {
        throw new AppError(FIX, {
          meterReading: [`The meter cannot go back. The last reading was ${m.meterReading}.`],
        });
      }
      const [{ first }] = (await em.query(
        `SELECT min("movedOn")::text AS first FROM machine_movements WHERE "machineId" = $1`,
        [m.id],
      )) as [{ first: string | null }];
      if (input.purchaseDate && first && input.purchaseDate > first) {
        throw new AppError(FIX, {
          purchaseDate: [t.machines.errors.purchaseAfterFirstLocation(formatDate(first))],
        });
      }
      applyDetails(m, input);
      m.updatedBy = actor.id;
      Object.assign(m, { category: undefined, site: undefined, chargeSite: undefined });
      await em.getRepository(Machine).save(m);
      await auditPurchaseCharge(em, actor, m, wasCharged, {
        siteId: m.chargeSiteId,
        price: m.purchasePrice,
      });
      const d = diff(before, snapshot(m, category.name, charged?.siteNo ?? null));
      if (d)
        await recordAudit(em, actor, {
          entityType: 'Machine',
          entityId: m.id,
          action: 'UPDATE',
          ...d,
        });
    });
  } catch (err) {
    const field = isUniqueViolation(err);
    if (field)
      throw new AppError(FIX, { [field]: ['This is already registered to another machine'] });
    throw err;
  }
}

export async function moveMachine(
  ds: DataSource,
  input: MoveMachineData,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const m = await lockMachine(em, input.machineId);
    if (!isInService(m.status)) {
      throw new AppError(
        `${m.machineNo} is ${t.machines.statuses[m.status].toLowerCase()} and cannot be moved.`,
      );
    }
    if (input.toType === m.locationType && input.toSiteId === m.siteId) {
      throw new AppError(FIX, {
        [input.toType === 'SITE' ? 'toSiteId' : 'toType']: ['The machine is already there'],
      });
    }
    const toSite = input.toSiteId ? await openSite(em, input.toSiteId, 'toSiteId') : null;
    const [{ last }] = (await em.query(
      `SELECT max("movedOn")::text AS last FROM machine_movements WHERE "machineId" = $1`,
      [m.id],
    )) as [{ last: string | null }];
    if (last && input.movedOn < last)
      throw new AppError(FIX, { movedOn: [t.machines.errors.moveBeforeLast(formatDate(last))] });
    if (input.movedByEmployeeId) {
      const e = await em
        .getRepository(Employee)
        .findOne({ where: { id: input.movedByEmployeeId } });
      if (!e || e.status !== 'ACTIVE')
        throw new AppError(FIX, { movedByEmployeeId: ['Choose an active employee'] });
    }
    const from = placeLabel(m.locationType, m.site);
    await em.getRepository(MachineMovement).save(
      em.getRepository(MachineMovement).create({
        machineId: m.id,
        movedOn: input.movedOn,
        fromType: m.locationType,
        fromSiteId: m.siteId,
        toType: input.toType,
        toSiteId: input.toSiteId,
        movedByEmployeeId: input.movedByEmployeeId,
        reason: input.reason,
        createdBy: actor.id,
        updatedBy: actor.id,
      }),
    );
    await em
      .getRepository(Machine)
      .update(m.id, { locationType: input.toType, siteId: input.toSiteId, updatedBy: actor.id });
    await recordAudit(em, actor, {
      entityType: 'Machine',
      entityId: m.id,
      action: 'UPDATE',
      oldValue: { location: from },
      newValue: { location: placeLabel(input.toType, toSite) },
    });
  });
}

export async function addMaintenance(
  ds: DataSource,
  input: MaintenanceData,
  actor: Actor,
): Promise<void> {
  if (input.billFileId)
    await assertFilesExist(ds, [
      { id: input.billFileId, purpose: 'MAINTENANCE_BILL', field: 'billFileId' },
    ]);
  await ds.transaction(async (em) => {
    const m = await lockMachine(em, input.machineId);
    if (!isInService(m.status)) {
      throw new AppError(
        `${m.machineNo} is ${t.machines.statuses[m.status].toLowerCase()}; maintenance cannot be recorded.`,
      );
    }
    if (m.purchaseDate && input.date < m.purchaseDate)
      throw new AppError(FIX, { date: ['Cannot be before the purchase date'] });
    if (m.meterUnit === 'NONE' && (input.meterReading || input.nextServiceMeter)) {
      throw new AppError(FIX, {
        meterReading: ['This machine has no meter. Set hours or km on the machine first.'],
      });
    }
    if (
      input.meterReading &&
      m.meterReading &&
      new Decimal(input.meterReading).lt(m.meterReading)
    ) {
      throw new AppError(FIX, {
        meterReading: [`The meter cannot go back. The last reading was ${m.meterReading}.`],
      });
    }

    const chargedSite = input.siteId ? await visitedSite(em, m.id, input.siteId, input.date) : null;

    await em.getRepository(MachineMaintenance).save(
      em.getRepository(MachineMaintenance).create({
        siteId: input.siteId,
        machineId: m.id,
        date: input.date,
        type: input.type,
        description: input.description,
        cost: input.cost,
        vendor: input.vendor,
        meterReading: input.meterReading,
        nextServiceDate: input.nextServiceDate,
        nextServiceMeter: input.nextServiceMeter,
        billFileId: input.billFileId,
        createdBy: actor.id,
        updatedBy: actor.id,
      }),
    );

    const changes: Partial<Machine> = { updatedBy: actor.id };
    if (input.meterReading) changes.meterReading = input.meterReading;
    // A service sets the next-service targets (cleared if none given); repairs/inspections only set them if given.
    if (input.type === 'SERVICE' || input.nextServiceDate)
      changes.nextServiceDate = input.nextServiceDate;
    if (input.type === 'SERVICE' || input.nextServiceMeter)
      changes.nextServiceMeter = input.nextServiceMeter;
    if (input.markWorking && m.status !== 'WORKING') {
      changes.status = 'WORKING';
      await em.getRepository(MachineStatusEvent).save(
        em.getRepository(MachineStatusEvent).create({
          machineId: m.id,
          date: input.date,
          fromStatus: m.status,
          toStatus: 'WORKING',
          reason: `${t.machines.maintenanceTypes[input.type]}: ${input.description}`,
          createdBy: actor.id,
          updatedBy: actor.id,
        }),
      );
    }
    await em.getRepository(Machine).update(m.id, changes);
    await recordAudit(em, actor, {
      entityType: 'Machine',
      entityId: m.id,
      action: 'UPDATE',
      newValue: {
        maintenance: `${t.machines.maintenanceTypes[input.type]} on ${formatDate(input.date)}: ${input.description} — ${formatLkr(input.cost)}`,
        ...(chargedSite ? { chargedTo: siteLabel(chargedSite) } : {}),
        ...(changes.status ? { status: 'WORKING' } : {}),
      },
      ...(changes.status ? { oldValue: { status: m.status } } : {}),
    });
  });
}

export async function changeStatus(
  ds: DataSource,
  input: StatusChangeData,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const m = await lockMachine(em, input.machineId);
    if (!allowedNextStatuses(m.status).includes(input.toStatus)) {
      throw new AppError(
        `${t.machines.statuses[m.status]} → ${t.machines.statuses[input.toStatus]} is not allowed.` +
          (m.status === 'LOST' || m.status === 'DISPOSED' ? ' This machine is written off.' : ''),
      );
    }
    const found = m.status === 'MISSING';
    const changes: Partial<Machine> = { status: input.toStatus, updatedBy: actor.id };

    // Found again: record where it turned up, as a move.
    if (found && input.foundType) {
      const toSiteId = input.foundType === 'SITE' ? input.foundSiteId : null;
      if (input.foundType !== m.locationType || toSiteId !== m.siteId) {
        if (toSiteId) await openSite(em, toSiteId, 'foundSiteId');
        await em.getRepository(MachineMovement).save(
          em.getRepository(MachineMovement).create({
            machineId: m.id,
            movedOn: input.date,
            fromType: m.locationType,
            fromSiteId: m.siteId,
            toType: input.foundType,
            toSiteId,
            reason: t.machines.foundHere,
            createdBy: actor.id,
            updatedBy: actor.id,
          }),
        );
        changes.locationType = input.foundType;
        changes.siteId = toSiteId;
      }
    }

    await em.getRepository(MachineStatusEvent).save(
      em.getRepository(MachineStatusEvent).create({
        machineId: m.id,
        date: input.date,
        fromStatus: m.status,
        toStatus: input.toStatus,
        reason: input.reason ?? (found ? t.machines.found : null),
        lastSeen: input.toStatus === 'MISSING' ? input.lastSeen : null,
        disposalValue: input.toStatus === 'DISPOSED' ? input.disposalValue : null,
        createdBy: actor.id,
        updatedBy: actor.id,
      }),
    );
    await em.getRepository(Machine).update(m.id, changes);
    await recordAudit(em, actor, {
      entityType: 'Machine',
      entityId: m.id,
      action: 'UPDATE',
      oldValue: { status: m.status },
      newValue: { status: input.toStatus, ...(input.reason ? { statusReason: input.reason } : {}) },
    });
  });
}

/** Only a machine with no history yet can be deleted; otherwise dispose of it. */
export async function deleteMachine(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const m = await lockMachine(em, id);
    const [{ n }] = (await em.query(
      `SELECT (SELECT count(*) FROM machine_movements WHERE "machineId" = $1) - 1
            + (SELECT count(*) FROM machine_maintenance WHERE "machineId" = $1)
            + (SELECT count(*) FROM machine_status_events WHERE "machineId" = $1) - 1 AS n`,
      [id],
    )) as [{ n: string }];
    if (Number(n) > 0)
      throw new AppError(
        'This machine has movements, maintenance or status history. Mark it as Disposed instead of deleting.',
      );
    if (m.chargeSiteId) throw new AppError(t.machines.errors.chargedCannotDelete);
    const [{ hires }] = (await em.query(
      `SELECT count(*)::int AS hires FROM machine_hires WHERE "replacesMachineId" = $1`,
      [id],
    )) as [{ hires: number }];
    if (hires > 0) throw new AppError(t.machines.errors.replacedByHireCannotDelete);
    await em.getRepository(Machine).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Machine',
      entityId: id,
      action: 'DELETE',
      oldValue: { machineNo: m.machineNo, name: m.name },
    });
  });
}

/** Machines physically at a site now (missing ones only "last seen" there are not counted). */
export async function countMachinesAtSite(
  em: EntityManager | DataSource,
  siteId: string,
): Promise<number> {
  const [{ n }] = (await em.query(
    `SELECT count(*)::int AS n FROM machines WHERE "siteId" = $1 AND "locationType" = 'SITE' AND "deletedAt" IS NULL AND status NOT IN ('MISSING', 'LOST', 'DISPOSED')`,
    [siteId],
  )) as [{ n: number }];
  return n;
}

/** Machines still on completed or cancelled sites (for the dashboard). */
export async function countMachinesWaitingReturn(em: EntityManager | DataSource): Promise<number> {
  const [{ n }] = (await em.query(
    `SELECT count(*)::int AS n FROM machines m JOIN sites s ON s.id = m."siteId"
      WHERE m."locationType" = 'SITE' AND m."deletedAt" IS NULL
        AND m.status IN ('WORKING', 'UNDER_REPAIR', 'BROKEN') AND s.status = ANY($1)`,
    [FINISHED_SITE_STATUSES],
  )) as [{ n: number }];
  return n;
}
