import type { DataSource } from 'typeorm';
import { User } from '@/server/entities';
import { LOCKOUT } from '@/server/auth/rate-limit';
import { verifyAgainstDummy, verifyPassword } from '@/server/auth/password';
import { recordAudit } from './audit.service';

export type LoginOutcome =
  | { ok: true; user: User }
  | { ok: false; reason: 'invalid' | 'disabled' | 'locked'; retryAfterMinutes?: number };

/**
 * Checks credentials and applies account lockout.
 * Same "invalid" answer for unknown user and wrong password.
 */
export async function login(
  ds: DataSource,
  identifier: string,
  password: string,
  ip: string | null,
  now: Date = new Date(),
): Promise<LoginOutcome> {
  const id = identifier.trim().toLowerCase();
  const repo = ds.getRepository(User);
  const user = await repo
    .createQueryBuilder('u')
    .addSelect('u.passwordHash')
    .where('(u.username = :id OR u.email = :id)', { id })
    .andWhere('u.deletedAt IS NULL')
    .getOne();

  if (!user) {
    await verifyAgainstDummy(password);
    await recordAudit(ds.manager, null, {
      entityType: 'Auth',
      action: 'LOGIN_FAILED',
      newValue: { identifier: id, reason: 'unknown_user', ip },
    });
    return { ok: false, reason: 'invalid' };
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    const mins = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000);
    return { ok: false, reason: 'locked', retryAfterMinutes: mins };
  }

  const valid = await verifyPassword(user.passwordHash, password);
  const actor = { id: user.id, fullName: user.fullName, ip };

  if (!valid) {
    const failures = user.failedLoginCount + 1;
    const lock = failures >= LOCKOUT.maxFailures;
    await repo.update(user.id, {
      failedLoginCount: lock ? 0 : failures,
      lockedUntil: lock ? new Date(now.getTime() + LOCKOUT.minutes * 60000) : null,
    });
    await recordAudit(ds.manager, actor, {
      entityType: 'User',
      entityId: user.id,
      action: lock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
      newValue: { reason: 'bad_password', failures },
    });
    return lock
      ? { ok: false, reason: 'locked', retryAfterMinutes: LOCKOUT.minutes }
      : { ok: false, reason: 'invalid' };
  }

  if (!user.isActive) return { ok: false, reason: 'disabled' };

  await repo.update(user.id, { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now });
  await recordAudit(ds.manager, actor, { entityType: 'User', entityId: user.id, action: 'LOGIN' });
  return { ok: true, user };
}
