import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import {
  clientDisplayName,
  formatClientNo,
  type ClientOrigin,
  type ClientStatus,
  type ClientType,
} from '@/lib/clients';
import { countryName } from '@/lib/countries';
import type { PhoneLabel } from '@/lib/phone';
import type { ClientData } from '@/lib/validation/client';
import { listQuerySchema, type ListQuery, type ListResult } from '@/lib/validation/list-query';
import { AppError } from '@/server/auth/errors';
import { Client, ClientPhone } from '@/server/entities';
import { diff, getEntityHistory, recordAudit, type HistoryEntry } from './audit.service';
import { applyPaging, applySorting, filterValues, likePattern } from './list-helpers';
import { clientHasPortalUsers } from './portal-user.service';
import type { Actor } from './types';

export interface ClientRow {
  id: string;
  clientNo: string;
  clientType: ClientType;
  displayName: string;
  companyName: string | null;
  firstName: string;
  lastName: string;
  origin: ClientOrigin;
  countryCode: string;
  nic: string | null;
  passportNo: string | null;
  primaryPhone: string | null;
  primaryEmail: string | null;
  city: string | null;
  district: string | null;
  province: string | null;
  status: ClientStatus;
  createdAt: string;
}

export interface ClientDetail extends ClientRow {
  businessRegNo: string | null;
  contactDesignation: string | null;
  phones: { number: string; label: PhoneLabel; isPrimary: boolean }[];
  emails: string[];
  addressLine: string;
  notes: string | null;
  updatedAt: string;
}

const sortedPhones = (phones: ClientPhone[] = []) =>
  [...phones].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder,
  );

function toRow(c: Client): ClientRow {
  return {
    id: c.id,
    clientNo: c.clientNo,
    clientType: c.clientType,
    displayName: clientDisplayName(c),
    companyName: c.companyName,
    firstName: c.firstName,
    lastName: c.lastName,
    origin: c.origin,
    countryCode: c.countryCode,
    nic: c.nic,
    passportNo: c.passportNo,
    primaryPhone: sortedPhones(c.phones)[0]?.number ?? null,
    primaryEmail: c.emails[0] ?? null,
    city: c.city,
    district: c.district,
    province: c.province,
    status: c.status,
    createdAt: c.createdAt.toISOString(),
  };
}

function toDetail(c: Client): ClientDetail {
  return {
    ...toRow(c),
    businessRegNo: c.businessRegNo,
    contactDesignation: c.contactDesignation,
    phones: sortedPhones(c.phones).map((p) => ({
      number: p.number,
      label: p.label,
      isPrimary: p.isPrimary,
    })),
    emails: c.emails,
    addressLine: c.addressLine,
    notes: c.notes,
    updatedAt: c.updatedAt.toISOString(),
  };
}

/** Flat, readable snapshot for the audit log. */
function snapshot(c: Client): Record<string, unknown> {
  const d = toDetail(c);
  return {
    clientType: d.clientType,
    companyName: d.companyName,
    businessRegNo: d.businessRegNo,
    firstName: d.firstName,
    lastName: d.lastName,
    contactDesignation: d.contactDesignation,
    origin: d.origin,
    country: countryName(d.countryCode),
    nic: d.nic,
    passportNo: d.passportNo,
    phones: d.phones
      .map((p) => `${p.number} (${p.label}${p.isPrimary ? ', main' : ''})`)
      .join('; '),
    emails: d.emails.join(', '),
    addressLine: d.addressLine,
    city: d.city,
    district: d.district,
    province: d.province,
    status: d.status,
    notes: d.notes,
  };
}

// ---------- Queries ----------

const SORTABLE: Record<string, string> = {
  clientNo: 'c.clientNo',
  displayName: `COALESCE(c.companyName, c.firstName || ' ' || c.lastName)`,
  countryCode: 'c.countryCode',
  city: 'c.city',
  status: 'c.status',
  createdAt: 'c.createdAt',
};

export async function listClients(ds: DataSource, raw: ListQuery): Promise<ListResult<ClientRow>> {
  const q = listQuerySchema.parse(raw);
  const qb = ds.getRepository(Client).createQueryBuilder('c').leftJoinAndSelect('c.phones', 'ph');

  if (q.globalFilter) {
    const params: Record<string, string> = { s: likePattern(q.globalFilter) };
    const digits = q.globalFilter.replace(/\D/g, '');
    let phoneClause = '';
    if (digits.length >= 4) {
      params.p = likePattern(digits.replace(/^0/, ''));
      phoneClause =
        ' OR EXISTS (SELECT 1 FROM client_phones x WHERE x."clientId" = c.id AND x.number LIKE :p)';
    }
    qb.andWhere(
      `(c.clientNo ILIKE :s OR c.companyName ILIKE :s OR c.firstName ILIKE :s OR c.lastName ILIKE :s
        OR (c.firstName || ' ' || c.lastName) ILIKE :s OR c.nic ILIKE :s OR c.passportNo ILIKE :s
        OR array_to_string(c.emails, ' ') ILIKE :s${phoneClause})`,
      params,
    );
  }

  const inFilter = (id: string, column: string) => {
    const values = filterValues(q, id);
    if (values.length) qb.andWhere(`${column} IN (:...${id})`, { [id]: values });
  };
  inFilter('clientType', 'c.clientType');
  inFilter('origin', 'c.origin');
  inFilter('countryCode', 'c.countryCode');
  inFilter('status', 'c.status');
  inFilter('province', 'c.province');
  inFilter('district', 'c.district');
  inFilter('city', 'c.city');

  applySorting(qb, q.sorting, SORTABLE, { column: 'c.clientNo', desc: true });
  applyPaging(qb, q);
  const [rows, total] = await qb.getManyAndCount();
  return { rows: rows.map(toRow), total };
}

async function loadClient(em: EntityManager, id: string): Promise<Client> {
  const c = await em.getRepository(Client).findOne({ where: { id }, relations: { phones: true } });
  if (!c) throw new AppError('Client not found.');
  return c;
}

export async function getClient(ds: DataSource, id: string): Promise<ClientDetail | null> {
  const c = await ds.getRepository(Client).findOne({ where: { id }, relations: { phones: true } });
  return c ? toDetail(c) : null;
}

export function getClientHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  return getEntityHistory(ds, 'Client', id);
}

/** Countries that have at least one client, for the filter list. */
export async function listClientCountries(ds: DataSource): Promise<string[]> {
  const rows: { countryCode: string }[] = await ds.query(
    `SELECT DISTINCT "countryCode" FROM clients WHERE "deletedAt" IS NULL ORDER BY 1`,
  );
  return rows.map((r) => r.countryCode);
}

// ---------- Commands ----------

const FIX = 'Please fix the highlighted fields.';

async function assertIdsFree(
  em: EntityManager,
  input: ClientData,
  exceptId?: string,
): Promise<void> {
  const check = async (
    where: string,
    params: Record<string, string>,
    field: string,
    label: string,
  ) => {
    const qb = em.getRepository(Client).createQueryBuilder('c').where(where, params);
    if (exceptId) qb.andWhere('c.id <> :exceptId', { exceptId });
    const clash = await qb.getOne();
    if (clash)
      throw new AppError(FIX, {
        [field]: [
          `This ${label} already belongs to ${clash.clientNo} (${clientDisplayName(clash)})`,
        ],
      });
  };
  if (input.nic) await check('c.nic = :nic', { nic: input.nic }, 'nic', 'NIC');
  if (input.passportNo) {
    await check(
      'c.passportNo = :pp AND c.countryCode = :cc',
      { pp: input.passportNo, cc: input.countryCode },
      'passportNo',
      'passport',
    );
  }
}

function applyInput(c: Client, input: ClientData): void {
  Object.assign(c, {
    clientType: input.clientType,
    companyName: input.companyName,
    businessRegNo: input.businessRegNo,
    firstName: input.firstName,
    lastName: input.lastName,
    contactDesignation: input.contactDesignation,
    origin: input.origin,
    countryCode: input.countryCode,
    nic: input.nic,
    passportNo: input.passportNo,
    emails: input.emails,
    addressLine: input.addressLine,
    city: input.city,
    district: input.district,
    province: input.province,
    status: input.status,
    notes: input.notes,
  });
}

const buildPhones = (input: ClientData) =>
  input.phones.map((p, i) => Object.assign(new ClientPhone(), { ...p, sortOrder: i }));

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === '23505'
  );
}
const DUPLICATE = new AppError(FIX, { nic: ['This NIC or passport is already registered'] });

export async function createClient(
  ds: DataSource,
  input: ClientData,
  actor: Actor,
): Promise<{ id: string; clientNo: string }> {
  try {
    return await ds.transaction(async (em) => {
      await assertIdsFree(em, input);
      const [{ n }] = (await em.query(`SELECT nextval('client_no_seq')::int AS n`)) as [
        { n: number },
      ];
      const c = em
        .getRepository(Client)
        .create({ clientNo: formatClientNo(n), createdBy: actor.id, updatedBy: actor.id });
      applyInput(c, input);
      c.phones = buildPhones(input);
      await em.getRepository(Client).save(c);
      await recordAudit(em, actor, {
        entityType: 'Client',
        entityId: c.id,
        action: 'CREATE',
        newValue: snapshot(c),
      });
      return { id: c.id, clientNo: c.clientNo };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw DUPLICATE;
    throw err;
  }
}

export async function updateClient(
  ds: DataSource,
  id: string,
  input: ClientData,
  actor: Actor,
): Promise<void> {
  try {
    await ds.transaction(async (em) => {
      await em.query(`SELECT 1 FROM clients WHERE id = $1 FOR UPDATE`, [id]);
      const c = await loadClient(em, id);
      const before = snapshot(c);
      await assertIdsFree(em, input, c.id);
      applyInput(c, input);
      c.updatedBy = actor.id;
      await em.getRepository(ClientPhone).delete({ clientId: c.id });
      c.phones = buildPhones(input).map((p) => Object.assign(p, { clientId: c.id }));
      await em.getRepository(Client).save(c);
      const d = diff(before, snapshot(c));
      if (d)
        await recordAudit(em, actor, {
          entityType: 'Client',
          entityId: c.id,
          action: 'UPDATE',
          ...d,
        });
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw DUPLICATE;
    throw err;
  }
}

/** Clients with sites cannot be deleted — mark them Inactive instead. */
export async function clientHasHistory(em: EntityManager, id: string): Promise<boolean> {
  const [{ n }] = (await em.query(
    `SELECT (SELECT count(*) FROM sites WHERE "clientId" = $1)
          + (SELECT count(*) FROM documents
              WHERE "clientId" = $1 AND status <> 'DRAFT' AND "deletedAt" IS NULL) AS n`,
    [id],
  )) as [{ n: string }];
  return Number(n) > 0 || (await clientHasPortalUsers(em, id));
}

export async function deleteClient(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const c = await loadClient(em, id);
    if (await clientHasHistory(em, id)) {
      throw new AppError(
        'This client has sites, payments or issued documents. Mark them as "Inactive" instead of deleting.',
      );
    }
    await em.getRepository(Client).softDelete(c.id);
    await recordAudit(em, actor, {
      entityType: 'Client',
      entityId: c.id,
      action: 'DELETE',
      oldValue: snapshot(c),
    });
  });
}
