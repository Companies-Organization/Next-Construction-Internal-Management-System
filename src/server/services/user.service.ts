import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import { type z } from 'zod';
import type { Role, StaffRole } from '@/lib/auth/roles';
import type { ListResult } from '@/lib/validation/list-query';
import { listQuerySchema, type ListQuery } from '@/lib/validation/list-query';
import type {
  createUserSchema,
  resetPasswordSchema,
  updateUserSchema,
} from '@/lib/validation/user';
import { t } from '@/lib/strings/en';
import { AppError } from '@/server/auth/errors';
import { isUniqueViolation } from './db-errors';
import { hashPassword, verifyPassword } from '@/server/auth/password';
import { User } from '@/server/entities';
import { diff, recordAudit } from './audit.service';
import { applyPaging, applySorting, filterValues, likePattern } from './list-helpers';
import { revokeAllForUser } from './token.service';
import type { Actor } from './types';

/** What the UI is allowed to see about a user. Never includes the password hash. */
export interface UserRow {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  /** Staff only: portal users are not listed here. */
  role: StaffRole;
  /** Site supervisors: the employee this account is. */
  employeeId: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  locked: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export function toUserRow(u: User, now: Date = new Date()): UserRow {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role as StaffRole,
    employeeId: u.employeeId,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    locked: !!u.lockedUntil && u.lockedUntil > now,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  };
}

const SORTABLE: Record<string, string> = {
  username: 'u.username',
  fullName: 'u.fullName',
  email: 'u.email',
  role: 'u.role',
  isActive: 'u.isActive',
  lastLoginAt: 'u.lastLoginAt',
  createdAt: 'u.createdAt',
};

export async function listUsers(ds: DataSource, raw: ListQuery): Promise<ListResult<UserRow>> {
  const q = listQuerySchema.parse(raw);
  // Portal users (clients) are managed on the client's page, not here.
  const qb = ds
    .getRepository(User)
    .createQueryBuilder('u')
    .where('u.deletedAt IS NULL')
    .andWhere("u.role <> 'CLIENT'");

  if (q.globalFilter) {
    qb.andWhere(
      '(u.username ILIKE :s OR u.fullName ILIKE :s OR u.email ILIKE :s OR u.phone ILIKE :s)',
      { s: likePattern(q.globalFilter) },
    );
  }
  for (const [id, col] of [
    ['username', 'u.username'],
    ['fullName', 'u.fullName'],
    ['email', 'u.email'],
  ] as const) {
    const v = filterValues(q, id)[0];
    if (v) qb.andWhere(`${col} ILIKE :f_${id}`, { [`f_${id}`]: likePattern(v) });
  }
  const roles = filterValues(q, 'role');
  if (roles.length) qb.andWhere('u.role IN (:...roles)', { roles });
  const active = filterValues(q, 'isActive')[0];
  if (active === 'true' || active === 'false')
    qb.andWhere('u.isActive = :active', { active: active === 'true' });

  applySorting(qb, q.sorting, SORTABLE, { column: 'u.fullName', desc: false });
  applyPaging(qb, q);
  const [users, total] = await qb.getManyAndCount();
  const now = new Date();
  return { rows: users.map((u) => toUserRow(u, now)), total };
}

export async function assertUnique(
  em: EntityManager,
  username: string,
  email: string | null,
  exceptId?: string,
): Promise<void> {
  const fieldErrors: Record<string, string[]> = {};
  const qb = em.getRepository(User).createQueryBuilder('u').where('u.deletedAt IS NULL');
  if (exceptId) qb.andWhere('u.id <> :exceptId', { exceptId });
  const clash = await qb
    .andWhere('(u.username = :username OR (:email::text IS NOT NULL AND u.email = :email))', {
      username,
      email,
    })
    .getMany();
  for (const u of clash) {
    if (u.username === username) fieldErrors.username = ['This username is already taken'];
    if (email && u.email === email)
      fieldErrors.email = ['This email is already used by another user'];
  }
  if (Object.keys(fieldErrors).length)
    throw new AppError('Please fix the highlighted fields.', fieldErrors);
}

/**
 * Locks every active admin, always in id order, before a change that could remove one. A second
 * change waits here, so its count below sees what the first one did.
 */
async function lockActiveAdmins(em: EntityManager): Promise<void> {
  await em.query(
    `SELECT id FROM users WHERE "deletedAt" IS NULL AND "isActive" AND role = 'ADMIN'
      ORDER BY id FOR UPDATE`,
  );
}

/** Stops the system from ending up with no active admin. Needs `lockActiveAdmins` first. */
async function assertAnotherActiveAdmin(em: EntityManager, excludingId: string): Promise<void> {
  const count = await em
    .getRepository(User)
    .createQueryBuilder('u')
    .where('u.deletedAt IS NULL AND u.isActive = true AND u.role = :r AND u.id <> :id', {
      r: 'ADMIN',
      id: excludingId,
    })
    .getCount();
  if (count === 0) throw new AppError('There must always be at least one active Admin.');
}

export async function loadForUpdate(em: EntityManager, id: string): Promise<User> {
  const user = await em
    .getRepository(User)
    .createQueryBuilder('u')
    .setLock('pessimistic_write')
    .where('u.id = :id AND u.deletedAt IS NULL', { id })
    .getOne();
  if (!user) throw new AppError('User not found.');
  return user;
}

const EMPLOYEE_TAKEN = () =>
  new AppError(t.common.fixFields, { employeeId: [t.users.employeeErrors.taken] });

/** A race between two accounts for one employee ends on the unique index: same message. */
async function linkRace<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (isUniqueViolation(err, 'UQ_users_employee')) throw EMPLOYEE_TAKEN();
    throw err;
  }
}

/** The employee must exist, be active, and have no other account. No link (null) is fine. */
async function assertEmployeeLinkable(
  em: EntityManager,
  employeeId: string | null,
  exceptUserId: string | null,
): Promise<void> {
  if (!employeeId) return;
  const found = (await em.query(
    `SELECT 1 FROM employees WHERE id = $1 AND status = 'ACTIVE' AND "deletedAt" IS NULL FOR SHARE`,
    [employeeId],
  )) as unknown[];
  if (!found.length)
    throw new AppError(t.common.fixFields, { employeeId: [t.users.employeeErrors.notActive] });
  const taken = (await em.query(
    `SELECT 1 FROM users WHERE "employeeId" = $1 AND "deletedAt" IS NULL AND ($2::uuid IS NULL OR id <> $2)`,
    [employeeId, exceptUserId],
  )) as unknown[];
  if (taken.length) throw EMPLOYEE_TAKEN();
}

export interface EmployeeOption {
  value: string;
  label: string;
}

/**
 * Employees a supervisor account may be linked to: active ones with no account yet, plus the one
 * this user already has.
 */
export async function linkableEmployees(
  ds: DataSource,
  currentUserId: string | null,
): Promise<EmployeeOption[]> {
  const rows = (await ds.query(
    `SELECT e.id, e."employeeNo", e."firstName", e."lastName" FROM employees e
      WHERE e."deletedAt" IS NULL
        AND (e.status = 'ACTIVE' OR e.id = (SELECT "employeeId" FROM users WHERE id = $1))
        AND NOT EXISTS (SELECT 1 FROM users u
                         WHERE u."employeeId" = e.id AND u."deletedAt" IS NULL
                           AND ($1::uuid IS NULL OR u.id <> $1))
      ORDER BY e."firstName", e."lastName"`,
    [currentUserId],
  )) as { id: string; employeeNo: string; firstName: string; lastName: string }[];
  return rows.map((e) => ({
    value: e.id,
    label: `${e.firstName} ${e.lastName} (${e.employeeNo})`,
  }));
}

export async function createUser(
  ds: DataSource,
  input: z.output<typeof createUserSchema>,
  actor: Actor,
): Promise<UserRow> {
  const passwordHash = await hashPassword(input.password);
  return linkRace(() =>
    ds.transaction(async (em) => {
      await assertUnique(em, input.username, input.email);
      await assertEmployeeLinkable(em, input.employeeId, null);
      const repo = em.getRepository(User);
      const user = repo.create({
        username: input.username,
        email: input.email,
        fullName: input.fullName,
        phone: input.phone,
        role: input.role,
        employeeId: input.employeeId,
        passwordHash,
        isActive: true,
        mustChangePassword: true,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      await repo.save(user);
      await recordAudit(em, actor, {
        entityType: 'User',
        entityId: user.id,
        action: 'CREATE',
        newValue: {
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          role: user.role,
          employeeId: user.employeeId,
        },
      });
      return toUserRow(user);
    }),
  );
}

export async function updateUser(
  ds: DataSource,
  input: z.output<typeof updateUserSchema>,
  actor: Actor,
): Promise<UserRow> {
  return linkRace(() =>
    ds.transaction(async (em) => {
      await lockActiveAdmins(em);
      const user = await loadForUpdate(em, input.id);
      if (user.role === 'CLIENT') throw new AppError(t.portalAccess.manageOnClientPage);
      await assertUnique(em, input.username, input.email, user.id);
      if (input.employeeId !== user.employeeId)
        await assertEmployeeLinkable(em, input.employeeId, user.id);

      const roleChanged = user.role !== input.role;
      if (roleChanged && user.role === 'ADMIN') {
        if (user.id === actor.id) throw new AppError('You cannot change your own role.');
        await assertAnotherActiveAdmin(em, user.id);
      }

      const changes: Partial<User> = {
        username: input.username,
        email: input.email,
        fullName: input.fullName,
        phone: input.phone,
        role: input.role,
        employeeId: input.employeeId,
      };
      const d = diff(user, changes);
      if (!d) return toUserRow(user);

      Object.assign(user, changes, { updatedBy: actor.id });
      // A role change signs the user out so their next session gets the new permissions.
      if (roleChanged) user.tokenVersion += 1;
      await em.getRepository(User).save(user);
      if (roleChanged) await revokeAllForUser(em, user.id, 'ROLE_CHANGED');
      await recordAudit(em, actor, {
        entityType: 'User',
        entityId: user.id,
        action: 'UPDATE',
        ...d,
      });
      return toUserRow(user);
    }),
  );
}

export async function setUserActive(
  ds: DataSource,
  id: string,
  isActive: boolean,
  actor: Actor,
): Promise<UserRow> {
  return ds.transaction(async (em) => {
    await lockActiveAdmins(em);
    const user = await loadForUpdate(em, id);
    if (user.isActive === isActive) return toUserRow(user);
    if (!isActive) {
      if (user.id === actor.id) throw new AppError('You cannot disable your own account.');
      if (user.role === 'ADMIN') await assertAnotherActiveAdmin(em, user.id);
      user.tokenVersion += 1; // signs them out everywhere
    } else {
      user.failedLoginCount = 0;
      user.lockedUntil = null;
    }
    user.isActive = isActive;
    user.updatedBy = actor.id;
    await em.getRepository(User).save(user);
    if (!isActive) await revokeAllForUser(em, user.id, 'USER_DISABLED');
    await recordAudit(em, actor, {
      entityType: 'User',
      entityId: user.id,
      action: isActive ? 'ENABLE' : 'DISABLE',
      oldValue: { isActive: !isActive },
      newValue: { isActive },
    });
    return toUserRow(user);
  });
}

/** Admin sets a temporary password; the user must change it at next sign-in. */
export async function resetUserPassword(
  ds: DataSource,
  input: z.output<typeof resetPasswordSchema>,
  actor: Actor,
): Promise<UserRow> {
  const passwordHash = await hashPassword(input.password);
  return ds.transaction(async (em) => {
    const user = await loadForUpdate(em, input.id);
    Object.assign(user, {
      passwordHash,
      mustChangePassword: user.id !== actor.id,
      tokenVersion: user.tokenVersion + 1,
      failedLoginCount: 0,
      lockedUntil: null,
      updatedBy: actor.id,
    });
    await em.getRepository(User).save(user);
    await revokeAllForUser(em, user.id, 'PASSWORD_RESET');
    await recordAudit(em, actor, {
      entityType: 'User',
      entityId: user.id,
      action: 'PASSWORD_RESET',
    });
    return toUserRow(user);
  });
}

/** Self-service change. Returns the new token version so the caller can re-issue the session cookie. */
export async function changeOwnPassword(
  ds: DataSource,
  userId: string,
  currentPassword: string,
  newPassword: string,
  actor: Actor,
  /** This device stays signed in; every other sign-in ends. */
  keepSessionId?: string,
): Promise<{ tokenVersion: number; role: Role }> {
  return ds.transaction(async (em) => {
    const user = await em
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .setLock('pessimistic_write')
      .where('u.id = :id AND u.deletedAt IS NULL', { id: userId })
      .getOne();
    if (!user) throw new AppError('User not found.');
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new AppError('Please fix the highlighted fields.', {
        currentPassword: ['Current password is incorrect'],
      });
    }
    user.passwordHash = await hashPassword(newPassword);
    user.mustChangePassword = false;
    user.tokenVersion += 1;
    user.updatedBy = actor.id;
    await em.getRepository(User).save(user);
    const ended = await revokeAllForUser(em, user.id, 'PASSWORD_CHANGED', keepSessionId);
    await recordAudit(em, actor, {
      entityType: 'User',
      entityId: user.id,
      action: 'PASSWORD_CHANGE',
      newValue: { otherSessionsSignedOut: ended },
    });
    return { tokenVersion: user.tokenVersion, role: user.role };
  });
}
