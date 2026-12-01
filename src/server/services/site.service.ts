import 'server-only';
import { formatDate, formatDateValue } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import type { DataSource, EntityManager } from 'typeorm';
import { clientDisplayName } from '@/lib/clients';
import {
  formatReceiptNo,
  formatSiteNo,
  type PaymentMethod,
  type PaymentStatus,
  type SiteStatus,
  type StageBasis,
  type StageStatus,
} from '@/lib/sites';
import {
  cmpMoney,
  resolvePlan,
  siteTotals,
  stageStatus,
  subMoney,
  sumMoney,
  type SiteTotals,
} from '@/lib/site-money';
import type { BudgetLevel } from '@/lib/site-costs';
import { listQuerySchema, type ListQuery, type ListResult } from '@/lib/validation/list-query';
import type { PaymentData, PaymentPlanData, SiteData } from '@/lib/validation/site';
import { t } from '@/lib/strings/en';
import { AppError } from '@/server/auth/errors';
import {
  Client,
  ClientPayment,
  ContractType,
  Employee,
  Site,
  SitePaymentStage,
  SiteVariation,
  SiteWorkType,
} from '@/server/entities';
import { diff, getEntityHistory, recordAudit, type HistoryEntry } from './audit.service';
import { assertFilesExist } from './file.service';
import { siteCosts } from './site-costs.service';
import { openAssignmentsAfter } from './workforce.service';
import {
  applyPaging,
  applySorting,
  dateRangeFilter,
  filterValues,
  likePattern,
} from './list-helpers';
import type { Actor } from './types';

const FIX = 'Please fix the highlighted fields.';
const today = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

// ---------- Shapes sent to the UI ----------

export interface SiteRow {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  clientId: string;
  clientNo: string;
  clientName: string;
  workTypeName: string;
  contractTypeName: string;
  city: string;
  district: string;
  province: string;
  supervisorName: string | null;
  startDate: string | null;
  expectedEndDate: string | null;
  contractValue: string;
  received: string;
  outstanding: string;
  /** Costs so far, budget use and estimated profit (see site-costs). */
  cost: string;
  budget: string | null;
  budgetUsedPercent: number | null;
  budgetLevel: BudgetLevel | null;
  profit: string;
}

export interface StageView {
  id: string;
  name: string;
  basis: StageBasis;
  percent: string | null;
  amount: string;
  dueDate: string | null;
  milestone: string | null;
  paid: string;
  balance: string;
  status: StageStatus;
}

export interface VariationView {
  id: string;
  date: string;
  description: string;
  amount: string;
  paid: string;
  createdByName: string | null;
}

export interface SiteDetail {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  client: { id: string; clientNo: string; name: string };
  workTypeId: string;
  workTypeName: string;
  contractTypeId: string;
  contractTypeName: string;
  includesMaterials: boolean;
  supervisor: { id: string; employeeNo: string; name: string } | null;
  addressLine: string;
  city: string;
  district: string;
  province: string;
  mapUrl: string | null;
  startDate: string | null;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  contractValue: string;
  budget: string | null;
  description: string | null;
  photoFileIds: string[];
  stages: StageView[];
  variations: VariationView[];
  totals: SiteTotals;
  createdAt: string;
}

export interface PaymentRow {
  id: string;
  receiptNo: string;
  paymentDate: string;
  amount: string;
  method: PaymentMethod;
  forLabel: string | null;
  referenceNo: string | null;
  chequeNo: string | null;
  chequeBank: string | null;
  chequeDate: string | null;
  slipFileId: string | null;
  notes: string | null;
  status: PaymentStatus;
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
  recordedByName: string | null;
}

export interface Option {
  value: string;
  label: string;
}

// ---------- Helpers ----------

/** Sum of non-voided payments, by site / stage / variation. */
async function paidBy(
  em: EntityManager,
  column: 'siteId' | 'stageId' | 'variationId',
  ids: string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows: { id: string; paid: string }[] = await em.query(
    `SELECT "${column}" AS id, COALESCE(sum(amount), 0)::text AS paid
       FROM client_payments
      WHERE "${column}" = ANY($1) AND status = 'RECORDED' AND "deletedAt" IS NULL
      GROUP BY "${column}"`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id, r.paid]));
}

async function variationsTotal(em: EntityManager, siteId: string): Promise<string> {
  const [{ total }] = (await em.query(
    `SELECT COALESCE(sum(amount), 0)::text AS total FROM site_variations WHERE "siteId" = $1 AND "deletedAt" IS NULL`,
    [siteId],
  )) as [{ total: string }];
  return total;
}

export async function lockSite(em: EntityManager, siteId: string): Promise<Site> {
  await em.query(`SELECT 1 FROM sites WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`, [siteId]);
  const site = await em
    .getRepository(Site)
    .findOne({ where: { id: siteId }, relations: { stages: true } });
  if (!site) throw new AppError('Site not found.');
  return site;
}

/** What the client still owes on a site (contract + extra work − payments received). */
export async function siteOutstanding(em: EntityManager, siteId: string): Promise<string | null> {
  const rows = (await em.query(
    `SELECT "contractValue"::text AS v FROM sites WHERE id = $1 AND "deletedAt" IS NULL`,
    [siteId],
  )) as { v: string }[];
  if (!rows[0]) return null;
  const received = (await paidBy(em, 'siteId', [siteId])).get(siteId) ?? '0';
  return subMoney(sumMoney([rows[0].v, await variationsTotal(em, siteId)]), received);
}

/** Live money figures of a site (contract + extra work, payments received), or null if gone. */
export async function siteMoney(
  db: DataSource | EntityManager,
  siteId: string,
): Promise<SiteTotals | null> {
  const em = 'manager' in db ? db.manager : db;
  const rows = (await em.query(
    `SELECT "contractValue"::text AS v, budget::text AS budget FROM sites WHERE id = $1 AND "deletedAt" IS NULL`,
    [siteId],
  )) as { v: string; budget: string | null }[];
  if (!rows[0]) return null;
  const [variations, paid] = await Promise.all([
    variationsTotal(em, siteId),
    paidBy(em, 'siteId', [siteId]),
  ]);
  return siteTotals(rows[0].v, variations, paid.get(siteId) ?? '0', rows[0].budget);
}

function planText(
  stages: { name: string; basis: StageBasis; percent: string | null; amount: string }[],
): string {
  return stages
    .map(
      (s) =>
        `${s.name}: ${s.basis === 'PERCENT' ? `${Number(s.percent)}% = ` : ''}${formatLkr(s.amount)}`,
    )
    .join('; ');
}

// ---------- Queries ----------

const SORTABLE: Record<string, string> = {
  siteNo: 's.siteNo',
  name: 's.name',
  status: 's.status',
  clientName: `COALESCE(c."companyName", c."firstName" || ' ' || c."lastName")`,
  city: 's.city',
  startDate: 's.startDate',
  expectedEndDate: 's.expectedEndDate',
  contractValue: 's.contractValue',
};

export async function listSites(
  ds: DataSource,
  raw: ListQuery,
  opts: { clientId?: string } = {},
): Promise<ListResult<SiteRow>> {
  const q = listQuerySchema.parse(raw);
  const qb = ds
    .getRepository(Site)
    .createQueryBuilder('s')
    .innerJoinAndSelect('s.client', 'c')
    .innerJoinAndSelect('s.workType', 'wt')
    .innerJoinAndSelect('s.contractType', 'ct')
    .leftJoinAndSelect('s.supervisor', 'sv');

  if (opts.clientId) qb.andWhere('s.clientId = :cid', { cid: opts.clientId });
  if (q.globalFilter) {
    qb.andWhere(
      `(s.siteNo ILIKE :s OR s.name ILIKE :s OR s.city ILIKE :s OR s.addressLine ILIKE :s OR c.clientNo ILIKE :s
        OR c.companyName ILIKE :s OR (c.firstName || ' ' || c.lastName) ILIKE :s)`,
      { s: likePattern(q.globalFilter) },
    );
  }
  const inFilter = (id: string, column: string) => {
    const values = filterValues(q, id);
    if (values.length) qb.andWhere(`${column} IN (:...${id})`, { [id]: values });
  };
  inFilter('status', 's.status');
  inFilter('workTypeId', 's.workTypeId');
  inFilter('contractTypeId', 's.contractTypeId');
  inFilter('clientId', 's.clientId');
  inFilter('supervisorId', 's.supervisorId');
  inFilter('province', 's.province');
  inFilter('district', 's.district');
  inFilter('city', 's.city');

  // Budget and profit filters need each site's costs; worked out for the matching sites first.
  const budgetLevels = filterValues(q, 'budgetLevel');
  const profitFilter = filterValues(q, 'profit');
  if (budgetLevels.length || profitFilter.length) {
    const ids = (await qb.clone().select('s.id', 'id').getRawMany<{ id: string }>()).map(
      (r) => r.id,
    );
    const all = await siteCosts(ds, ids);
    const keep = ids.filter((id) => {
      const c = all.get(id)!;
      if (budgetLevels.length && !budgetLevels.includes(c.budgetLevel ?? 'NONE')) return false;
      if (profitFilter.length === 1) {
        const loss = cmpMoney(c.profit, '0') < 0;
        if (profitFilter[0] === 'loss' ? !loss : loss) return false;
      }
      return true;
    });
    qb.andWhere(keep.length ? 's.id IN (:...keep)' : '1 = 0', { keep });
  }

  applySorting(qb, q.sorting, SORTABLE, { column: 's.siteNo', desc: true });
  applyPaging(qb, q);
  const [sites, total] = await qb.getManyAndCount();

  const ids = sites.map((s) => s.id);
  const [received, variations] = await Promise.all([
    paidBy(ds.manager, 'siteId', ids),
    ids.length
      ? (ds.query(
          `SELECT "siteId" AS id, sum(amount)::text AS total FROM site_variations WHERE "siteId" = ANY($1) AND "deletedAt" IS NULL GROUP BY "siteId"`,
          [ids],
        ) as Promise<{ id: string; total: string }[]>)
      : Promise.resolve([]),
  ]);
  const varBySite = new Map(variations.map((v) => [v.id, v.total]));
  const costBySite = await siteCosts(ds, ids);

  return {
    total,
    rows: sites.map((s) => {
      const t = siteTotals(
        s.contractValue,
        varBySite.get(s.id) ?? '0',
        received.get(s.id) ?? '0',
        s.budget,
      );
      return {
        id: s.id,
        siteNo: s.siteNo,
        name: s.name,
        status: s.status,
        clientId: s.clientId,
        clientNo: s.client.clientNo,
        clientName: clientDisplayName(s.client),
        workTypeName: s.workType.name,
        contractTypeName: s.contractType.name,
        city: s.city,
        district: s.district,
        province: s.province,
        supervisorName: s.supervisor ? `${s.supervisor.firstName} ${s.supervisor.lastName}` : null,
        startDate: s.startDate,
        expectedEndDate: s.expectedEndDate,
        contractValue: t.totalDue,
        received: t.received,
        outstanding: t.outstanding,
        cost: costBySite.get(s.id)?.total ?? '0.00',
        budget: costBySite.get(s.id)?.budget ?? null,
        budgetUsedPercent: costBySite.get(s.id)?.budgetUsedPercent ?? null,
        budgetLevel: costBySite.get(s.id)?.budgetLevel ?? null,
        profit: costBySite.get(s.id)?.profit ?? t.totalDue,
      };
    }),
  };
}

export async function getSite(ds: DataSource, id: string): Promise<SiteDetail | null> {
  const s = await ds.getRepository(Site).findOne({
    where: { id },
    relations: { client: true, workType: true, contractType: true, supervisor: true, stages: true },
  });
  if (!s) return null;
  const stages = [...s.stages].sort((a, b) => a.sortOrder - b.sortOrder);
  const variations = await ds
    .getRepository(SiteVariation)
    .find({ where: { siteId: id }, order: { date: 'ASC', createdAt: 'ASC' } });
  const [stagePaid, varPaid, sitePaid, varUsers] = await Promise.all([
    paidBy(
      ds.manager,
      'stageId',
      stages.map((x) => x.id),
    ),
    paidBy(
      ds.manager,
      'variationId',
      variations.map((v) => v.id),
    ),
    paidBy(ds.manager, 'siteId', [id]),
    variations.length
      ? (ds.query(`SELECT id, "fullName" FROM users WHERE id = ANY($1)`, [
          variations.map((v) => v.createdBy).filter(Boolean),
        ]) as Promise<{ id: string; fullName: string }[]>)
      : Promise.resolve([]),
  ]);
  const userName = new Map(varUsers.map((u) => [u.id, u.fullName]));
  const now = today();
  const varTotal = sumMoney(variations.map((v) => v.amount));

  return {
    id: s.id,
    siteNo: s.siteNo,
    name: s.name,
    status: s.status,
    client: { id: s.client.id, clientNo: s.client.clientNo, name: clientDisplayName(s.client) },
    workTypeId: s.workTypeId,
    workTypeName: s.workType.name,
    contractTypeId: s.contractTypeId,
    contractTypeName: s.contractType.name,
    includesMaterials: s.contractType.includesMaterials,
    supervisor: s.supervisor
      ? {
          id: s.supervisor.id,
          employeeNo: s.supervisor.employeeNo,
          name: `${s.supervisor.firstName} ${s.supervisor.lastName}`,
        }
      : null,
    addressLine: s.addressLine,
    city: s.city,
    district: s.district,
    province: s.province,
    mapUrl: s.mapUrl,
    startDate: s.startDate,
    expectedEndDate: s.expectedEndDate,
    actualEndDate: s.actualEndDate,
    contractValue: s.contractValue,
    budget: s.budget,
    description: s.description,
    photoFileIds: s.photoFileIds,
    stages: stages.map((st) => {
      const paid = stagePaid.get(st.id) ?? '0.00';
      return {
        id: st.id,
        name: st.name,
        basis: st.basis,
        percent: st.percent,
        amount: st.amount,
        dueDate: st.dueDate,
        milestone: st.milestone,
        paid: sumMoney([paid]),
        balance: subMoney(st.amount, paid),
        status: stageStatus(st.amount, paid, st.dueDate, now),
      };
    }),
    variations: variations.map((v) => ({
      id: v.id,
      date: v.date,
      description: v.description,
      amount: v.amount,
      paid: sumMoney([varPaid.get(v.id)]),
      createdByName: v.createdBy ? (userName.get(v.createdBy) ?? null) : null,
    })),
    totals: siteTotals(s.contractValue, varTotal, sitePaid.get(id) ?? '0', s.budget),
    createdAt: s.createdAt.toISOString(),
  };
}

export function getSiteHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  return getEntityHistory(ds, 'Site', id);
}

const PAYMENT_SORTABLE: Record<string, string> = {
  receiptNo: 'p.receiptNo',
  paymentDate: 'p.paymentDate',
  amount: 'p.amount',
  method: 'p.method',
  status: 'p.status',
};

export async function listPayments(
  ds: DataSource,
  raw: ListQuery,
  scope: { siteId?: string; clientId?: string },
): Promise<ListResult<PaymentRow & { siteId: string; siteNo: string; siteName: string }>> {
  const q = listQuerySchema.parse(raw);
  const qb = ds
    .getRepository(ClientPayment)
    .createQueryBuilder('p')
    .innerJoinAndSelect('p.site', 's')
    .leftJoinAndSelect('p.stage', 'st')
    .leftJoinAndSelect('p.variation', 'v');
  if (scope.siteId) qb.andWhere('p.siteId = :sid', { sid: scope.siteId });
  if (scope.clientId) qb.andWhere('p.clientId = :cid', { cid: scope.clientId });
  if (q.globalFilter) {
    qb.andWhere(
      `(p.receiptNo ILIKE :s OR p.referenceNo ILIKE :s OR p.chequeNo ILIKE :s OR p.notes ILIKE :s OR st.name ILIKE :s OR v.description ILIKE :s OR s.siteNo ILIKE :s OR s.name ILIKE :s)`,
      { s: likePattern(q.globalFilter) },
    );
  }
  const methods = filterValues(q, 'method');
  if (methods.length) qb.andWhere('p.method IN (:...methods)', { methods });
  const statuses = filterValues(q, 'status');
  if (statuses.length) qb.andWhere('p.status IN (:...statuses)', { statuses });
  const range = dateRangeFilter(q, 'date');
  if (range.from) qb.andWhere('p.paymentDate >= :from', { from: range.from });
  if (range.to) qb.andWhere('p.paymentDate <= :to', { to: range.to });

  applySorting(qb, q.sorting, PAYMENT_SORTABLE, { column: 'p.paymentDate', desc: true });
  qb.addOrderBy('p.receiptNo', 'DESC');
  applyPaging(qb, q);
  const [rows, total] = await qb.getManyAndCount();

  const userIds = [...new Set(rows.map((r) => r.createdBy).filter((x): x is string => !!x))];
  const users: { id: string; fullName: string }[] = userIds.length
    ? await ds.query(`SELECT id, "fullName" FROM users WHERE id = ANY($1)`, [userIds])
    : [];
  const userName = new Map(users.map((u) => [u.id, u.fullName]));

  return {
    total,
    rows: rows.map((p) => ({
      id: p.id,
      receiptNo: p.receiptNo,
      paymentDate: p.paymentDate,
      amount: p.amount,
      method: p.method,
      forLabel: p.stage
        ? p.stage.name
        : p.variation
          ? `Extra work: ${p.variation.description}`
          : null,
      referenceNo: p.referenceNo,
      chequeNo: p.chequeNo,
      chequeBank: p.chequeBank,
      chequeDate: p.chequeDate,
      slipFileId: p.slipFileId,
      notes: p.notes,
      status: p.status,
      voidReason: p.voidReason,
      voidedByName: p.voidedByName,
      voidedAt: p.voidedAt?.toISOString() ?? null,
      recordedByName: p.createdBy ? (userName.get(p.createdBy) ?? null) : null,
      siteId: p.siteId,
      siteNo: p.site.siteNo,
      siteName: p.site.name,
    })),
  };
}

/** Options for the site form. Archived/inactive values are included only when the site already uses them. */
export async function siteFormOptions(ds: DataSource, current?: SiteDetail | null) {
  const [clients, workTypes, contractTypes, supervisors, cities] = await Promise.all([
    ds.query(
      `SELECT id, "clientNo", "clientType", "companyName", "firstName", "lastName", status FROM clients
        WHERE "deletedAt" IS NULL AND (status = 'ACTIVE' OR id = $1) ORDER BY COALESCE("companyName", "firstName" || ' ' || "lastName")`,
      [current?.client.id ?? null],
    ) as Promise<
      {
        id: string;
        clientNo: string;
        clientType: 'INDIVIDUAL' | 'COMPANY';
        companyName: string | null;
        firstName: string;
        lastName: string;
      }[]
    >,
    ds.query(
      `SELECT id, name FROM site_work_types WHERE "deletedAt" IS NULL AND ("isActive" OR id = $1) ORDER BY "sortOrder", name`,
      [current?.workTypeId ?? null],
    ) as Promise<{ id: string; name: string }[]>,
    ds.query(
      `SELECT id, name, "includesMaterials" FROM contract_types WHERE "deletedAt" IS NULL AND ("isActive" OR id = $1) ORDER BY "sortOrder", name`,
      [current?.contractTypeId ?? null],
    ) as Promise<{ id: string; name: string; includesMaterials: boolean }[]>,
    ds.query(
      `SELECT e.id, e."employeeNo", e."firstName", e."lastName", t.name AS type FROM employees e
         JOIN employee_types t ON t.id = e."primaryTypeId"
        WHERE e."deletedAt" IS NULL AND (e.status = 'ACTIVE' OR e.id = $1)
        ORDER BY e."firstName", e."lastName"`,
      [current?.supervisor?.id ?? null],
    ) as Promise<
      { id: string; employeeNo: string; firstName: string; lastName: string; type: string }[]
    >,
    ds.query(
      `SELECT city FROM employees WHERE "deletedAt" IS NULL
        UNION SELECT city FROM clients WHERE "deletedAt" IS NULL AND "countryCode" = 'LK' AND city IS NOT NULL
        UNION SELECT city FROM sites WHERE "deletedAt" IS NULL
        ORDER BY city LIMIT 1000`,
    ) as Promise<{ city: string }[]>,
  ]);
  return {
    clients: clients.map((c) => ({
      value: c.id,
      label: `${clientDisplayName(c)} (${c.clientNo})`,
    })),
    workTypes: workTypes.map((w) => ({ value: w.id, label: w.name })),
    contractTypes: contractTypes.map((c) => ({
      value: c.id,
      label: c.name,
      includesMaterials: c.includesMaterials,
    })),
    supervisors: supervisors.map((e) => ({
      value: e.id,
      label: `${e.firstName} ${e.lastName} · ${e.type} (${e.employeeNo})`,
    })),
    cities: cities.map((c) => c.city),
  };
}

// ---------- Site commands ----------

function snapshot(
  s: Site,
  names: { client: string; workType: string; contractType: string; supervisor: string | null },
): Record<string, unknown> {
  return {
    name: s.name,
    client: names.client,
    workType: names.workType,
    contractType: names.contractType,
    status: s.status,
    supervisor: names.supervisor,
    addressLine: s.addressLine,
    city: s.city,
    district: s.district,
    province: s.province,
    mapUrl: s.mapUrl,
    startDate: s.startDate,
    expectedEndDate: s.expectedEndDate,
    actualEndDate: s.actualEndDate,
    contractValue: s.contractValue,
    budget: s.budget,
    description: s.description,
    photos: s.photoFileIds.length,
  };
}

async function resolveRefs(em: EntityManager, input: SiteData, current?: Site) {
  const errors: Record<string, string[]> = {};
  const client = await em.getRepository(Client).findOne({ where: { id: input.clientId } });
  if (!client || (client.status !== 'ACTIVE' && current?.clientId !== client.id))
    errors.clientId = ['Choose an active client'];
  const workType = await em
    .getRepository(SiteWorkType)
    .findOne({ where: { id: input.workTypeId } });
  if (!workType || (!workType.isActive && current?.workTypeId !== workType.id))
    errors.workTypeId = ['Choose an active work type'];
  const contractType = await em
    .getRepository(ContractType)
    .findOne({ where: { id: input.contractTypeId } });
  if (!contractType || (!contractType.isActive && current?.contractTypeId !== contractType.id)) {
    errors.contractTypeId = ['Choose an active contract type'];
  }
  let supervisor: Employee | null = null;
  if (input.supervisorId) {
    supervisor = await em.getRepository(Employee).findOne({ where: { id: input.supervisorId } });
    if (
      !supervisor ||
      (supervisor.status !== 'ACTIVE' && current?.supervisorId !== supervisor.id)
    ) {
      errors.supervisorId = ['Choose an active employee'];
    }
  }
  if (Object.keys(errors).length) throw new AppError(FIX, errors);
  return {
    client: client!,
    workType: workType!,
    contractType: contractType!,
    supervisor,
    names: {
      client: `${clientDisplayName(client!)} (${client!.clientNo})`,
      workType: workType!.name,
      contractType: contractType!.name,
      supervisor: supervisor
        ? `${supervisor.firstName} ${supervisor.lastName} (${supervisor.employeeNo})`
        : null,
    },
  };
}

function applySiteInput(s: Site, input: SiteData): void {
  Object.assign(s, {
    name: input.name,
    clientId: input.clientId,
    workTypeId: input.workTypeId,
    contractTypeId: input.contractTypeId,
    status: input.status,
    supervisorId: input.supervisorId,
    addressLine: input.addressLine,
    city: input.city,
    district: input.district,
    province: input.province,
    mapUrl: input.mapUrl,
    startDate: input.startDate,
    expectedEndDate: input.expectedEndDate,
    actualEndDate: input.actualEndDate,
    contractValue: input.contractValue,
    budget: input.budget,
    description: input.description,
    photoFileIds: input.photoFileIds,
  });
}

const photoRefs = (input: SiteData) =>
  input.photoFileIds.map((id, i) => ({
    id,
    purpose: 'SITE_PHOTO' as const,
    field: `photoFileIds.${i}`,
  }));

export async function createSite(
  ds: DataSource,
  input: SiteData,
  actor: Actor,
): Promise<{ id: string; siteNo: string }> {
  await assertFilesExist(ds, photoRefs(input));
  return ds.transaction(async (em) => {
    const refs = await resolveRefs(em, input);
    const [{ n }] = (await em.query(`SELECT nextval('site_no_seq')::int AS n`)) as [{ n: number }];
    const s = em
      .getRepository(Site)
      .create({ siteNo: formatSiteNo(n), createdBy: actor.id, updatedBy: actor.id });
    applySiteInput(s, input);
    s.stages = [];
    await em.getRepository(Site).save(s);
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: s.id,
      action: 'CREATE',
      newValue: snapshot(s, refs.names),
    });
    return { id: s.id, siteNo: s.siteNo };
  });
}

export async function updateSite(
  ds: DataSource,
  id: string,
  input: SiteData,
  actor: Actor,
): Promise<void> {
  await assertFilesExist(ds, photoRefs(input));
  await ds.transaction(async (em) => {
    const s = await lockSite(em, id);
    const beforeRefs = await resolveRefs(
      em,
      {
        ...input,
        clientId: s.clientId,
        workTypeId: s.workTypeId,
        contractTypeId: s.contractTypeId,
        supervisorId: s.supervisorId,
      },
      s,
    );
    const before = snapshot(s, beforeRefs.names);
    const refs = await resolveRefs(em, input, s);

    // Deliveries are only recorded for sites where we supply materials; keep it that way.
    if (input.contractTypeId !== s.contractTypeId) {
      const [ct] = (await em.query(`SELECT "includesMaterials" FROM contract_types WHERE id = $1`, [
        input.contractTypeId,
      ])) as { includesMaterials: boolean }[];
      if (ct && !ct.includesMaterials) {
        const [{ n }] = (await em.query(
          `SELECT count(*)::int AS n FROM deliveries WHERE "siteId" = $1 AND status = 'RECORDED' AND "deletedAt" IS NULL`,
          [s.id],
        )) as [{ n: number }];
        if (n > 0) throw new AppError(FIX, { contractTypeId: [t.siteMaterials.hasDeliveries(n)] });
      }
    }

    // Plan tasks must stay inside the site dates, or they could no longer be edited.
    const outside = (await em.query(
      `SELECT title, "startDate"::text AS "startDate", "endDate"::text AS "endDate"
         FROM site_plan_tasks
        WHERE "siteId" = $1 AND "deletedAt" IS NULL
          AND (("startDate" < $2::date) OR ("endDate" > $3::date))
        ORDER BY "startDate", title LIMIT 1`,
      [s.id, input.startDate, input.expectedEndDate],
    )) as { title: string; startDate: string; endDate: string }[];
    if (outside[0]) {
      const task = outside[0];
      const early = !!input.startDate && task.startDate < input.startDate;
      throw new AppError(FIX, {
        [early ? 'startDate' : 'expectedEndDate']: [
          t.sitePlan.errors.siteDatesTask(
            task.title,
            formatDateValue(early ? task.startDate : task.endDate),
          ),
        ],
      });
    }

    // A finished site must not still have workers assigned. Machines may stay on it: they show as
    // "waiting to return" until they are moved out.
    if (
      (input.status === 'COMPLETED' || input.status === 'CANCELLED') &&
      input.status !== s.status
    ) {
      const until =
        input.status === 'COMPLETED' && input.actualEndDate ? input.actualEndDate : today();
      const openAssignments = await openAssignmentsAfter(em, { siteId: s.id }, until);
      if (openAssignments > 0)
        throw new AppError(FIX, { status: [t.workforce.errors.openOnSite(openAssignments)] });
    }

    // Payments are tied to the client: once money is received, the client cannot change.
    if (input.clientId !== s.clientId) {
      const [{ n }] = (await em.query(
        `SELECT count(*)::int AS n FROM client_payments WHERE "siteId" = $1`,
        [s.id],
      )) as [{ n: number }];
      if (n > 0)
        throw new AppError(FIX, {
          clientId: ['This site already has client payments, so its client cannot change.'],
        });
      // Payment requests belong to the client who sent them (and their slips are theirs).
      const [{ r }] = (await em.query(
        `SELECT count(*)::int AS r FROM client_payment_requests WHERE "siteId" = $1`,
        [s.id],
      )) as [{ r: number }];
      if (r > 0) throw new AppError(FIX, { clientId: [t.paymentRequests.errors.siteHasRequests] });
    }

    // A new contract value must still fit the payment plan and what has been received.
    if (input.contractValue !== s.contractValue) {
      const stages = [...s.stages].sort((a, b) => a.sortOrder - b.sortOrder);
      const plan = resolvePlan(input.contractValue, stages);
      if (!plan.ok) {
        throw new AppError(FIX, {
          contractValue: [
            `The payment plan no longer adds up: ${plan.message} Update the payment plan first.`,
          ],
        });
      }
      const paid = await paidBy(
        em,
        'stageId',
        stages.map((x) => x.id),
      );
      for (const [i, st] of stages.entries()) {
        if (cmpMoney(plan.amounts[i]!, paid.get(st.id) ?? '0') < 0) {
          throw new AppError(FIX, {
            contractValue: [
              `"${st.name}" would become less than what has already been paid for it.`,
            ],
          });
        }
        st.amount = plan.amounts[i]!;
      }
      const received = (await paidBy(em, 'siteId', [s.id])).get(s.id) ?? '0';
      const totalDue = sumMoney([input.contractValue, await variationsTotal(em, s.id)]);
      if (cmpMoney(totalDue, received) < 0) {
        throw new AppError(FIX, {
          contractValue: [
            `The client has already paid ${formatLkr(received)}. The contract cannot be less than that.`,
          ],
        });
      }
      await em.getRepository(SitePaymentStage).save(stages);
    }

    applySiteInput(s, input);
    s.updatedBy = actor.id;
    // Relations were not loaded; clear any stale relation objects so the new ids win.
    Object.assign(s, {
      client: undefined,
      workType: undefined,
      contractType: undefined,
      supervisor: undefined,
    });
    await em.getRepository(Site).save(s);
    const d = diff(before, snapshot(s, refs.names));
    if (d)
      await recordAudit(em, actor, { entityType: 'Site', entityId: s.id, action: 'UPDATE', ...d });
  });
}

/** Sites with payments, extra work, a work plan or daily progress cannot be deleted — set them to Cancelled instead. */
export async function deleteSite(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const s = await lockSite(em, id);
    const [{ n }] = (await em.query(
      `SELECT (SELECT count(*) FROM client_payments WHERE "siteId" = $1)
            + (SELECT count(*) FROM site_variations WHERE "siteId" = $1 AND "deletedAt" IS NULL)
            + (SELECT count(*) FROM machine_movements WHERE "fromSiteId" = $1 OR "toSiteId" = $1)
            + (SELECT count(*) FROM site_assignments WHERE "siteId" = $1)
            + (SELECT count(*) FROM deliveries WHERE "siteId" = $1)
            + (SELECT count(*) FROM machine_hires WHERE "siteId" = $1)
            + (SELECT count(*) FROM site_expenses WHERE "siteId" = $1)
            + (SELECT count(*) FROM machines WHERE "chargeSiteId" = $1 AND "deletedAt" IS NULL)
            + (SELECT count(*) FROM site_plan_tasks WHERE "siteId" = $1 AND "deletedAt" IS NULL)
            + (SELECT count(*) FROM site_daily_progress WHERE "siteId" = $1 AND "deletedAt" IS NULL)
            + (SELECT count(*) FROM documents WHERE "siteId" = $1 AND status <> 'DRAFT' AND "deletedAt" IS NULL) AS n`,
      [id],
    )) as [{ n: string }];
    if (Number(n) > 0)
      throw new AppError(
        'This site has payments, extra work, machine movements, worker assignments, deliveries, rented machines, expenses, machines charged to it, work plan, daily progress or issued documents recorded. Set its status to "Cancelled" instead of deleting.',
      );
    await em.getRepository(Site).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: id,
      action: 'DELETE',
      oldValue: { siteNo: s.siteNo, name: s.name },
    });
  });
}

// ---------- Payment plan ----------

export async function savePaymentPlan(
  ds: DataSource,
  input: PaymentPlanData,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const site = await lockSite(em, input.siteId);
    const existing = new Map(site.stages.map((st) => [st.id, st]));
    const plan = resolvePlan(site.contractValue, input.stages);
    if (!plan.ok) throw new AppError(plan.message, { _form: [plan.message] });

    const paid = await paidBy(em, 'stageId', [...existing.keys()]);
    const keepIds = new Set(input.stages.map((s) => s.id).filter((x): x is string => !!x));
    for (const id of keepIds)
      if (!existing.has(id))
        throw new AppError('A stage no longer exists. Reload the page and try again.');

    // Stages with payments cannot be removed, or reduced below what was paid.
    for (const [id, st] of existing) {
      const p = paid.get(id) ?? '0';
      if (!keepIds.has(id) && cmpMoney(p, '0') > 0) {
        throw new AppError(
          `"${st.name}" already has payments (${formatLkr(p)}) and cannot be removed.`,
        );
      }
    }
    const repo = em.getRepository(SitePaymentStage);
    const next = input.stages.map((s, i) => {
      const amount = plan.amounts[i]!;
      if (s.id && cmpMoney(amount, paid.get(s.id) ?? '0') < 0) {
        throw new AppError(
          `"${s.name}" would be less than what has already been paid for it (${formatLkr(paid.get(s.id) ?? '0')}).`,
        );
      }
      return repo.create({
        ...(s.id ? { id: s.id } : {}),
        siteId: site.id,
        sortOrder: i,
        name: s.name,
        basis: s.basis,
        percent: s.percent,
        amount,
        dueDate: s.dueDate,
        milestone: s.milestone,
      });
    });
    const removed = [...existing.keys()].filter((id) => !keepIds.has(id));
    if (removed.length) await repo.delete(removed);
    await repo.save(next);

    const before = planText([...site.stages].sort((a, b) => a.sortOrder - b.sortOrder));
    const after = planText(next);
    if (before !== after) {
      await recordAudit(em, actor, {
        entityType: 'Site',
        entityId: site.id,
        action: 'UPDATE',
        oldValue: { paymentPlan: before || null },
        newValue: { paymentPlan: after || null },
      });
    }
  });
}

// ---------- Extra work (variations) ----------

export async function addVariation(
  ds: DataSource,
  input: { siteId: string; date: string; description: string; amount: string },
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const site = await lockSite(em, input.siteId);
    const repo = em.getRepository(SiteVariation);
    const v = repo.create({ ...input, createdBy: actor.id, updatedBy: actor.id });
    await repo.save(v);
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: site.id,
      action: 'UPDATE',
      newValue: {
        extraWorkAdded: `${input.description} — ${formatLkr(input.amount)} (${formatDate(input.date)})`,
      },
    });
  });
}

export async function deleteVariation(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const v = await em.getRepository(SiteVariation).findOne({ where: { id } });
    if (!v) throw new AppError('Extra work item not found.');
    await lockSite(em, v.siteId);
    const [{ n }] = (await em.query(
      `SELECT count(*)::int AS n FROM client_payments WHERE "variationId" = $1`,
      [id],
    )) as [{ n: number }];
    if (n > 0)
      throw new AppError('Payments are linked to this extra work, so it cannot be removed.');
    // Removing extra work must not leave the client having paid more than they owe.
    const received = (await paidBy(em, 'siteId', [v.siteId])).get(v.siteId) ?? '0';
    const site = await em.getRepository(Site).findOneByOrFail({ id: v.siteId });
    const totalAfter = subMoney(
      sumMoney([site.contractValue, await variationsTotal(em, v.siteId)]),
      v.amount,
    );
    if (cmpMoney(totalAfter, received) < 0)
      throw new AppError(
        'The client has already paid more than the total would be without this extra work.',
      );
    await em.getRepository(SiteVariation).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: v.siteId,
      action: 'UPDATE',
      oldValue: {
        extraWorkRemoved: `${v.description} — ${formatLkr(v.amount)} (${formatDate(v.date)})`,
      },
    });
  });
}

// ---------- Client payments ----------

export async function recordPayment(
  ds: DataSource,
  input: PaymentData,
  actor: Actor,
): Promise<{ id: string; receiptNo: string }> {
  if (input.slipFileId)
    await assertFilesExist(ds, [
      { id: input.slipFileId, purpose: 'PAYMENT_SLIP', field: 'slipFileId' },
    ]);
  return ds.transaction((em) => recordPaymentTx(em, input, actor));
}

/** What a payment needs, without the form's `target` field. */
export type PaymentTxInput = Omit<PaymentData, 'target'>;

/**
 * Records a client payment inside the caller's transaction, with every rule of `recordPayment`:
 * locks the site, refuses more than is outstanding or left on the stage / extra work, takes the
 * next RCPT number and writes the audit. The caller has checked that the slip file exists.
 */
export async function recordPaymentTx(
  em: EntityManager,
  input: PaymentTxInput,
  actor: Actor,
): Promise<{ id: string; receiptNo: string }> {
  // Locking the site serialises payments for it, so two people cannot overpay at the same time.
  const site = await lockSite(em, input.siteId);
  const received = (await paidBy(em, 'siteId', [site.id])).get(site.id) ?? '0';
  const totalDue = sumMoney([site.contractValue, await variationsTotal(em, site.id)]);
  const outstanding = subMoney(totalDue, received);
  if (cmpMoney(input.amount, outstanding) > 0) {
    throw new AppError(FIX, {
      amount: [
        cmpMoney(outstanding, '0') <= 0
          ? 'Nothing is outstanding on this site. Add the extra work first if the client is paying for more.'
          : `This is more than the client owes. Outstanding: ${formatLkr(outstanding)}.`,
      ],
    });
  }

  let forLabel: string | null = null;
  if (input.stageId) {
    const stage = site.stages.find((s) => s.id === input.stageId);
    if (!stage) throw new AppError(FIX, { target: ['Choose a stage of this site'] });
    const left = subMoney(
      stage.amount,
      (await paidBy(em, 'stageId', [stage.id])).get(stage.id) ?? '0',
    );
    if (cmpMoney(input.amount, left) > 0)
      throw new AppError(FIX, {
        amount: [`"${stage.name}" only has ${formatLkr(left)} left to pay.`],
      });
    forLabel = stage.name;
  }
  if (input.variationId) {
    const v = await em
      .getRepository(SiteVariation)
      .findOne({ where: { id: input.variationId, siteId: site.id } });
    if (!v) throw new AppError(FIX, { target: ['Choose extra work from this site'] });
    const left = subMoney(v.amount, (await paidBy(em, 'variationId', [v.id])).get(v.id) ?? '0');
    if (cmpMoney(input.amount, left) > 0)
      throw new AppError(FIX, {
        amount: [`This extra work only has ${formatLkr(left)} left to pay.`],
      });
    forLabel = `Extra work: ${v.description}`;
  }

  const [{ n }] = (await em.query(`SELECT nextval('receipt_no_seq')::int AS n`)) as [{ n: number }];
  const repo = em.getRepository(ClientPayment);
  const p = repo.create({
    receiptNo: formatReceiptNo(n),
    siteId: site.id,
    clientId: site.clientId,
    stageId: input.stageId,
    variationId: input.variationId,
    paymentDate: input.paymentDate,
    amount: input.amount,
    method: input.method,
    referenceNo: input.referenceNo,
    chequeNo: input.chequeNo,
    chequeBank: input.chequeBank,
    chequeDate: input.chequeDate,
    slipFileId: input.slipFileId,
    notes: input.notes,
    status: 'RECORDED',
    createdBy: actor.id,
    updatedBy: actor.id,
  });
  await repo.save(p);
  const detail = {
    receiptNo: p.receiptNo,
    date: p.paymentDate,
    amount: p.amount,
    method: p.method,
    for: forLabel,
  };
  await recordAudit(em, actor, {
    entityType: 'ClientPayment',
    entityId: p.id,
    action: 'CREATE',
    newValue: detail,
  });
  await recordAudit(em, actor, {
    entityType: 'Site',
    entityId: site.id,
    action: 'UPDATE',
    newValue: { paymentReceived: `${p.receiptNo} — ${formatLkr(p.amount)}` },
  });
  return { id: p.id, receiptNo: p.receiptNo };
}

export async function voidPayment(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const p = await em.getRepository(ClientPayment).findOne({ where: { id } });
    if (!p) throw new AppError('Payment not found.');
    await lockSite(em, p.siteId);
    if (p.status === 'VOIDED') throw new AppError('This payment is already voided.');
    Object.assign(p, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    await em.getRepository(ClientPayment).save(p);
    await recordAudit(em, actor, {
      entityType: 'ClientPayment',
      entityId: p.id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: p.siteId,
      action: 'UPDATE',
      newValue: { paymentVoided: `${p.receiptNo} — ${formatLkr(p.amount)}: ${reason}` },
    });
  });
}

// ---------- Client summary ----------

export interface ClientSiteSummary {
  sites: SiteRow[];
  totals: { totalDue: string; received: string; outstanding: string };
}

export async function getClientSites(ds: DataSource, clientId: string): Promise<ClientSiteSummary> {
  const { rows } = await listSites(
    ds,
    { pageIndex: 0, pageSize: 500, sorting: [{ id: 'siteNo', desc: true }] },
    { clientId },
  );
  return {
    sites: rows,
    totals: {
      totalDue: sumMoney(rows.map((r) => r.contractValue)),
      received: sumMoney(rows.map((r) => r.received)),
      outstanding: sumMoney(rows.map((r) => r.outstanding)),
    },
  };
}
