import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import { t } from '@/lib/strings/en';
import { User } from '@/server/entities';
import { LOCKOUT } from '@/server/auth/rate-limit';
import { verifyAgainstDummy, verifyPassword } from '@/server/auth/password';
import { dbRateLimit, dbRateLimitReset, LIMITS } from '@/server/auth/db-rate-limit';
import { taintObject } from '@/server/security/taint';
import { recordAudit } from './audit.service';
import {
  hashToken,
  issueSession,
  lockUser,
  revokeAllForUser,
  revokeSessionIn,
  type ClientInfo,
  type TokenPair,
  type TokenSettings,
} from './token.service';

export type LoginOutcome =
  | { ok: true; user: User }
  | { ok: false; reason: 'invalid' | 'disabled' | 'locked'; retryAfterMinutes?: number };

/**
 * Checks credentials and applies account lockout. A successful sign-in is not recorded here
 * but with its session (`recordSignIn`).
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

  // This row carries the password hash: React must never serialise it to the client.
  taintObject('Do not pass a user row (it holds the password hash) to the client.', user);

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

  return { ok: true, user };
}

/** What a successful sign-in changes: saved in the same transaction as its session. */
async function recordSignIn(em: EntityManager, user: User, ip: string) {
  await em
    .getRepository(User)
    .update(user.id, { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() });
  await recordAudit(
    em,
    { id: user.id, fullName: user.fullName, ip },
    { entityType: 'User', entityId: user.id, action: 'LOGIN' },
  );
}

export type SignInOutcome =
  | { ok: true; user: User; pair: TokenPair }
  | {
      ok: false;
      reason: 'invalid' | 'disabled' | 'locked' | 'rate_limited';
      retryAfterMinutes?: number;
    }
  /** The right password on the other group's sign-in page (no session was made). */
  | { ok: false; reason: 'wrong_portal'; audience: SignInAudience };

/** Which sign-in page was used: staff (`/login`) or clients (`/portal/login`). */
export type SignInAudience = 'staff' | 'client';

/**
 * The whole sign-in: rate limits (per IP and per account, kept in the database),
 * the credential check with lockout, then a new session with an access/refresh pair.
 * The web form and POST /api/auth/login both use this.
 */
export async function signIn(
  ds: DataSource,
  identifier: string,
  password: string,
  client: ClientInfo,
  settings: TokenSettings,
  /** The page used; without one (the API) any role may sign in. */
  audience?: SignInAudience,
): Promise<SignInOutcome> {
  const id = identifier.trim().toLowerCase();
  const ip = client.ip ?? 'unknown';
  for (const [key, rule] of [
    [`login:ip:${ip}`, LIMITS.loginPerIp],
    [`login:acct:${id}`, LIMITS.loginPerAccount],
  ] as const) {
    const hit = await dbRateLimit(ds, key, rule.limit, rule.windowMs);
    if (!hit.allowed) {
      await recordAudit(ds.manager, null, {
        entityType: 'Auth',
        action: 'RATE_LIMITED',
        newValue: { endpoint: 'login', identifier: id, ip, limit: key.split(':')[1] },
      });
      return {
        ok: false,
        reason: 'rate_limited',
        retryAfterMinutes: Math.max(1, Math.ceil(hit.retryAfterMs / 60_000)),
      };
    }
  }
  const outcome = await login(ds, id, password, ip);
  if (!outcome.ok) return outcome;
  if (audience && (outcome.user.role === 'CLIENT') !== (audience === 'client')) {
    // Checked only after the password, so it tells nothing to someone guessing.
    const { user } = outcome;
    await recordAudit(
      ds.manager,
      { id: user.id, fullName: user.fullName, ip },
      {
        entityType: 'User',
        entityId: user.id,
        action: 'LOGIN_FAILED',
        newValue: { reason: 'wrong_portal', page: audience },
      },
    );
    return { ok: false, reason: 'wrong_portal', audience };
  }
  const pair = await issueSession(ds, outcome.user, client, settings, (em) =>
    recordSignIn(em, outcome.user, ip),
  );
  if (!pair) {
    // Disabled, or the password or role changed, while the password was being checked.
    const { user } = outcome;
    await recordAudit(
      ds.manager,
      { id: user.id, fullName: user.fullName, ip },
      {
        entityType: 'User',
        entityId: user.id,
        action: 'LOGIN_FAILED',
        newValue: { reason: 'account_changed' },
      },
    );
    return { ok: false, reason: 'invalid' };
  }
  await dbRateLimitReset(ds, `login:acct:${id}`);
  return { ok: true, user: outcome.user, pair };
}

/** The message (and HTTP status) for a failed sign-in, shared by the form and the API. */
export function signInError(o: Exclude<SignInOutcome, { ok: true }>): {
  message: string;
  status: number;
} {
  if (o.reason === 'wrong_portal')
    return {
      message: o.audience === 'staff' ? t.auth.wrongPortalOnStaff : t.auth.wrongPortalOnClient,
      status: 403,
    };
  if (o.reason === 'rate_limited') return { message: t.auth.rateLimited, status: 429 };
  if (o.reason === 'locked')
    return { message: t.auth.locked(o.retryAfterMinutes ?? 15), status: 423 };
  if (o.reason === 'disabled') return { message: t.auth.disabled, status: 403 };
  return { message: t.auth.invalid, status: 401 };
}

/** Ends one sign-in: by its refresh token, or the session of the current access token. */
export async function signOutSession(
  ds: DataSource,
  ctx: {
    user: { id: string; fullName: string; sessionId: string } | null;
    refreshToken: string | null;
    ip: string | null;
  },
): Promise<void> {
  await ds.transaction(async (em) => {
    let sessionId = ctx.user?.sessionId ?? null;
    let userId = ctx.user?.id ?? null;
    if (ctx.refreshToken) {
      const [row] = (await em.query(
        `SELECT "sessionId", "userId" FROM refresh_tokens WHERE "tokenHash" = $1`,
        [hashToken(ctx.refreshToken)],
      )) as { sessionId: string; userId: string }[];
      if (row) ({ sessionId, userId } = row);
    }
    if (!sessionId || !userId) return;
    await lockUser(em, userId);
    await revokeSessionIn(em, sessionId, 'LOGOUT');
    await recordAudit(
      em,
      { id: userId, fullName: ctx.user?.fullName ?? '', ip: ctx.ip },
      {
        entityType: 'User',
        entityId: userId,
        action: 'LOGOUT',
        newValue: { session: sessionId },
      },
    );
  });
}

/** Ends every sign-in of a user, on every device. */
export async function signOutEverywhere(
  ds: DataSource,
  user: { id: string; fullName: string },
  ip: string | null,
): Promise<number> {
  return ds.transaction(async (em) => {
    await lockUser(em, user.id);
    const n = await revokeAllForUser(em, user.id, 'LOGOUT_ALL');
    await recordAudit(
      em,
      { id: user.id, fullName: user.fullName, ip },
      {
        entityType: 'User',
        entityId: user.id,
        action: 'LOGOUT_ALL',
        newValue: { sessions: n },
      },
    );
    return n;
  });
}

/** Ends one of the user's own sign-ins (from the My sessions page). */
export async function signOutOwnSession(
  ds: DataSource,
  user: { id: string; fullName: string },
  sessionId: string,
  ip: string | null,
): Promise<boolean> {
  return ds.transaction(async (em) => {
    await lockUser(em, user.id);
    const [own] = (await em.query(
      `SELECT 1 FROM refresh_tokens WHERE "sessionId" = $1 AND "userId" = $2 LIMIT 1`,
      [sessionId, user.id],
    )) as unknown[];
    if (!own) return false;
    const n = await revokeSessionIn(em, sessionId, 'SIGNED_OUT_BY_USER');
    if (n > 0)
      await recordAudit(
        em,
        { id: user.id, fullName: user.fullName, ip },
        {
          entityType: 'User',
          entityId: user.id,
          action: 'SESSION_REVOKED',
          newValue: { session: sessionId },
        },
      );
    return n > 0;
  });
}
