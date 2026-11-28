import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import { type z } from 'zod';
import { generatePassword } from '@/lib/auth/password-gen';
import { t } from '@/lib/strings/en';
import type { createPortalUserSchema } from '@/lib/validation/portal-user';
import { AppError } from '@/server/auth/errors';
import { hashPassword } from '@/server/auth/password';
import { User } from '@/server/entities';
import { recordAudit } from './audit.service';
import { revokeAllForUser } from './token.service';
import type { Actor } from './types';
import { assertUnique, loadForUpdate } from './user.service';

/** What the admin sees about a portal sign-in. Never a hash, never a password. */
export interface PortalUserRow {
  id: string;
  clientId: string;
  username: string;
  fullName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

function toRow(u: User): PortalUserRow {
  return {
    id: u.id,
    clientId: u.clientId!,
    username: u.username,
    fullName: u.fullName,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  };
}

export async function listPortalUsers(ds: DataSource, clientId: string): Promise<PortalUserRow[]> {
  const users = await ds.getRepository(User).find({
    where: { clientId, role: 'CLIENT' },
    order: { createdAt: 'ASC' },
  });
  return users.map(toRow);
}

/** The user row, locked, and only if it is a portal user (never a staff account). */
async function loadPortalUser(em: EntityManager, id: string): Promise<User> {
  const user = await loadForUpdate(em, id);
  if (user.role !== 'CLIENT' || !user.clientId) throw new AppError(t.portalAccess.notPortalUser);
  return user;
}

/**
 * Creates a portal sign-in for a client with a generated password. The plain password is
 * returned to the caller once and is not stored, logged or audited (only its argon2 hash is kept).
 */
export async function createPortalUser(
  ds: DataSource,
  input: z.output<typeof createPortalUserSchema>,
  actor: Actor,
): Promise<{ user: PortalUserRow; password: string }> {
  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  return ds.transaction(async (em) => {
    // Lock the client so it cannot be deleted while its first sign-in is being made.
    const [client] = (await em.query(
      `SELECT status FROM clients WHERE id = $1 AND "deletedAt" IS NULL FOR SHARE`,
      [input.clientId],
    )) as { status: string }[];
    if (!client) throw new AppError(t.portalAccess.clientNotFound);
    if (client.status !== 'ACTIVE') throw new AppError(t.portalAccess.onlyActive);
    await assertUnique(em, input.username, null);
    const repo = em.getRepository(User);
    const user = repo.create({
      username: input.username,
      email: null,
      fullName: input.fullName,
      phone: null,
      role: 'CLIENT',
      clientId: input.clientId,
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
        fullName: user.fullName,
        role: 'CLIENT',
        clientId: input.clientId,
        portal: true,
      },
    });
    return { user: toRow(user), password };
  });
}

/** A new generated password, shown once. The client is signed out everywhere and must change it. */
export async function resetPortalUserPassword(
  ds: DataSource,
  id: string,
  actor: Actor,
): Promise<{ user: PortalUserRow; password: string }> {
  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  return ds.transaction(async (em) => {
    const user = await loadPortalUser(em, id);
    Object.assign(user, {
      passwordHash,
      mustChangePassword: true,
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
      newValue: { portal: true },
    });
    return { user: toRow(user), password };
  });
}

export async function setPortalUserActive(
  ds: DataSource,
  id: string,
  isActive: boolean,
  actor: Actor,
): Promise<PortalUserRow> {
  return ds.transaction(async (em) => {
    const user = await loadPortalUser(em, id);
    if (user.isActive === isActive) return toRow(user);
    if (!isActive)
      user.tokenVersion += 1; // signs them out on their next request
    else Object.assign(user, { failedLoginCount: 0, lockedUntil: null });
    user.isActive = isActive;
    user.updatedBy = actor.id;
    await em.getRepository(User).save(user);
    if (!isActive) await revokeAllForUser(em, user.id, 'USER_DISABLED');
    await recordAudit(em, actor, {
      entityType: 'User',
      entityId: user.id,
      action: isActive ? 'ENABLE' : 'DISABLE',
      oldValue: { isActive: !isActive },
      newValue: { isActive, portal: true },
    });
    return toRow(user);
  });
}

/** Used by client deletion: a client with a portal sign-in cannot be deleted. */
export async function clientHasPortalUsers(em: EntityManager, clientId: string): Promise<boolean> {
  const rows = (await em.query(
    `SELECT 1 FROM users WHERE "clientId" = $1 AND "deletedAt" IS NULL LIMIT 1`,
    [clientId],
  )) as unknown[];
  return rows.length > 0;
}
