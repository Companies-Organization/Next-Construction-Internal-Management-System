import 'server-only';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { Role } from '@/lib/auth/roles';
import { signAccessToken } from '@/server/auth/jwt';
import { RefreshToken, User } from '@/server/entities';
import { recordAudit } from './audit.service';

/**
 * Access + refresh tokens.
 * - Access token: RS256 JWT, short-lived, carries the session id (sid).
 * - Refresh token: 256 random bits, stored only as a SHA-256 hash. Every refresh retires
 *   the token used and issues a new one in the same "family" (session).
 * - Re-using a retired token (outside a short race window) means it was copied:
 *   the whole session is revoked and the event is audited.
 */

export interface TokenSettings {
  privateKeyPem: string;
  keyId: string;
  accessMinutes: number;
  refreshDays: number;
  sessionMaxDays: number;
}

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

export interface TokenPair {
  accessToken: string;
  accessExpiresAt: Date;
  refreshToken: string;
  refreshExpiresAt: Date;
  sessionId: string;
}

/** Two tabs refreshing at the same moment: the slower one gets "try again", not a lockout. */
export const ROTATION_GRACE_MS = 30_000;

export type RevokeReason =
  | 'ROTATED'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'REUSE_DETECTED'
  | 'EXPIRED'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET'
  | 'USER_DISABLED'
  | 'ROLE_CHANGED'
  | 'SIGNED_OUT_BY_USER';

export const hashToken = (raw: string): string => createHash('sha256').update(raw).digest('hex');
const newRawToken = (): string => randomBytes(32).toString('base64url');
const days = (n: number) => n * 86_400_000;

async function accessFor(
  user: { id: string; role: Role; tokenVersion: number; mustChangePassword: boolean },
  sessionId: string,
  s: TokenSettings,
): Promise<{ token: string; expiresAt: Date }> {
  const token = await signAccessToken(
    {
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion,
      mcp: user.mustChangePassword,
      sid: sessionId,
    },
    { privateKeyPem: s.privateKeyPem, keyId: s.keyId, ttlMinutes: s.accessMinutes },
  );
  return { token, expiresAt: new Date(Date.now() + s.accessMinutes * 60_000) };
}

async function insertRefresh(
  em: EntityManager,
  data: {
    userId: string;
    sessionId: string;
    sessionStartedAt: Date;
    sessionExpiresAt: Date;
    refreshDays: number;
    client: ClientInfo;
  },
): Promise<{ row: RefreshToken; raw: string }> {
  const raw = newRawToken();
  const expiresAt = new Date(
    Math.min(Date.now() + days(data.refreshDays), data.sessionExpiresAt.getTime()),
  );
  const row = em.getRepository(RefreshToken).create({
    userId: data.userId,
    sessionId: data.sessionId,
    tokenHash: hashToken(raw),
    sessionStartedAt: data.sessionStartedAt,
    expiresAt,
    sessionExpiresAt: data.sessionExpiresAt,
    ip: data.client.ip?.slice(0, 64) ?? null,
    userAgent: data.client.userAgent?.slice(0, 300) ?? null,
  });
  await em.getRepository(RefreshToken).save(row);
  return { row, raw };
}

/**
 * One lock order for sign-ins: the user row first, then that user's tokens. User changes hold
 * the row FOR UPDATE, so they and any token work wait for each other, instead of deadlocking or
 * missing a token. NO KEY UPDATE leaves the tokens' foreign key to the row free.
 */
export async function lockUser(em: EntityManager, userId: string) {
  const [row] = (await em.query(
    `SELECT "isActive", "tokenVersion" FROM users
      WHERE id = $1 AND "deletedAt" IS NULL FOR NO KEY UPDATE`,
    [userId],
  )) as { isActive: boolean; tokenVersion: number }[];
  return row;
}

/**
 * Starts a new signed-in session for a user who has just proved who they are. Returns null if
 * the account was disabled, or its password or role changed, since `user` was read.
 */
export async function issueSession(
  ds: DataSource,
  user: User,
  client: ClientInfo,
  s: TokenSettings,
  /**
   * Runs once the account is accepted: what must be saved together with the session. It must
   * write through `em` only; another connection would wait for the user lock held here.
   */
  onAccepted?: (em: EntityManager) => Promise<void>,
): Promise<TokenPair | null> {
  const sessionId = randomUUID();
  const now = new Date();
  const saved = await ds.transaction(async (em) => {
    const current = await lockUser(em, user.id);
    if (!current?.isActive || current.tokenVersion !== user.tokenVersion) return null;
    await onAccepted?.(em);
    return insertRefresh(em, {
      userId: user.id,
      sessionId,
      sessionStartedAt: now,
      sessionExpiresAt: new Date(now.getTime() + days(s.sessionMaxDays)),
      refreshDays: s.refreshDays,
      client,
    });
  });
  if (!saved) return null;
  const { row, raw } = saved;
  const access = await accessFor(user, sessionId, s);
  return {
    accessToken: access.token,
    accessExpiresAt: access.expiresAt,
    refreshToken: raw,
    refreshExpiresAt: row.expiresAt,
    sessionId,
  };
}

export type RefreshOutcome =
  | { ok: true; pair: TokenPair; user: User }
  | { ok: false; reason: 'invalid' | 'expired' | 'revoked' | 'reused' | 'raced' };

/** Swaps a refresh token for a new pair (rotation). */
export async function refreshSession(
  ds: DataSource,
  raw: string | undefined | null,
  client: ClientInfo,
  s: TokenSettings,
): Promise<RefreshOutcome> {
  if (!raw || raw.length > 200) return { ok: false, reason: 'invalid' };
  const hash = hashToken(raw);
  return ds.transaction(async (em) => {
    const repo = em.getRepository(RefreshToken);
    const [owner] = (await em.query(`SELECT "userId" FROM refresh_tokens WHERE "tokenHash" = $1`, [
      hash,
    ])) as { userId: string }[];
    if (!owner) return { ok: false, reason: 'invalid' } as const;
    await lockUser(em, owner.userId);
    // Read again under the lock: a sign-out or user change may have just retired the token.
    const [found] = (await em.query(
      `SELECT id FROM refresh_tokens WHERE "tokenHash" = $1 FOR UPDATE`,
      [hash],
    )) as { id: string }[];
    if (!found) return { ok: false, reason: 'invalid' } as const;
    const t = await repo.findOneByOrFail({ id: found.id });
    const now = Date.now();

    if (t.revokedAt) {
      if (t.revokedReason === 'ROTATED') {
        if (now - t.revokedAt.getTime() <= ROTATION_GRACE_MS)
          return { ok: false, reason: 'raced' } as const;
        // An old token came back: someone has a copy. End the whole sign-in.
        const n = await revokeSessionIn(em, t.sessionId, 'REUSE_DETECTED');
        const owner = await em.getRepository(User).findOne({ where: { id: t.userId } });
        await recordAudit(
          em,
          { id: t.userId, fullName: owner?.fullName ?? '', ip: client.ip },
          {
            entityType: 'User',
            entityId: t.userId,
            action: 'TOKEN_REUSE_DETECTED',
            newValue: {
              session: t.sessionId,
              revokedTokens: n,
              ip: client.ip,
              userAgent: client.userAgent,
            },
          },
        );
        return { ok: false, reason: 'reused' } as const;
      }
      return { ok: false, reason: 'revoked' } as const;
    }
    if (t.expiresAt.getTime() <= now || t.sessionExpiresAt.getTime() <= now) {
      await repo.update(t.id, { revokedAt: new Date(), revokedReason: 'EXPIRED' });
      return { ok: false, reason: 'expired' } as const;
    }
    const user = await em.getRepository(User).findOne({ where: { id: t.userId } });
    if (!user || !user.isActive) {
      await revokeSessionIn(em, t.sessionId, 'USER_DISABLED');
      return { ok: false, reason: 'revoked' } as const;
    }

    const next = await insertRefresh(em, {
      userId: t.userId,
      sessionId: t.sessionId,
      sessionStartedAt: t.sessionStartedAt,
      sessionExpiresAt: t.sessionExpiresAt,
      refreshDays: s.refreshDays,
      client,
    });
    await repo.update(t.id, {
      revokedAt: new Date(),
      revokedReason: 'ROTATED',
      replacedById: next.row.id,
    });
    const access = await accessFor(user, t.sessionId, s);
    return {
      ok: true,
      user,
      pair: {
        accessToken: access.token,
        accessExpiresAt: access.expiresAt,
        refreshToken: next.raw,
        refreshExpiresAt: next.row.expiresAt,
        sessionId: t.sessionId,
      },
    } as const;
  });
}

/** Revokes every live token of one session. Returns how many were revoked. */
export async function revokeSessionIn(
  em: EntityManager,
  sessionId: string,
  reason: RevokeReason,
): Promise<number> {
  const res = (await em.query(
    `UPDATE refresh_tokens SET "revokedAt" = now(), "revokedReason" = $2
      WHERE "sessionId" = $1 AND "revokedAt" IS NULL`,
    [sessionId, reason],
  )) as [unknown, number];
  return res[1] ?? 0;
}

/** Revokes all of a user's sessions (optionally keeping one, e.g. the current device). */
export async function revokeAllForUser(
  em: EntityManager,
  userId: string,
  reason: RevokeReason,
  keepSessionId?: string,
): Promise<number> {
  const res = (await em.query(
    `UPDATE refresh_tokens SET "revokedAt" = now(), "revokedReason" = $2
      WHERE "userId" = $1 AND "revokedAt" IS NULL AND ($3::uuid IS NULL OR "sessionId" <> $3)`,
    [userId, reason, keepSessionId ?? null],
  )) as [unknown, number];
  return res[1] ?? 0;
}

/** True while the session still has a live refresh token (i.e. it was not signed out). */
export async function isSessionActive(db: DataSource | EntityManager, sessionId: string) {
  const [row] = (await db.query(
    `SELECT 1 FROM refresh_tokens
      WHERE "sessionId" = $1 AND "revokedAt" IS NULL AND "sessionExpiresAt" > now() LIMIT 1`,
    [sessionId],
  )) as unknown[];
  return !!row;
}

export interface SessionRow {
  sessionId: string;
  startedAt: string;
  lastUsedAt: string;
  expiresAt: string;
  ip: string | null;
  userAgent: string | null;
  current: boolean;
}

/** A user's signed-in devices, most recently used first. */
export async function listSessions(
  ds: DataSource,
  userId: string,
  currentSessionId: string | null,
): Promise<SessionRow[]> {
  const rows = (await ds.query(
    `SELECT "sessionId", "sessionStartedAt", "createdAt", "expiresAt", ip, "userAgent"
       FROM refresh_tokens
      WHERE "userId" = $1 AND "revokedAt" IS NULL AND "expiresAt" > now() AND "sessionExpiresAt" > now()
      ORDER BY "createdAt" DESC`,
    [userId],
  )) as {
    sessionId: string;
    sessionStartedAt: Date;
    createdAt: Date;
    expiresAt: Date;
    ip: string | null;
    userAgent: string | null;
  }[];
  return rows.map((r) => ({
    sessionId: r.sessionId,
    startedAt: r.sessionStartedAt.toISOString(),
    lastUsedAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    ip: r.ip,
    userAgent: r.userAgent,
    current: r.sessionId === currentSessionId,
  }));
}

/** A fresh access token for an existing session (after a password change bumps the version). */
export async function reissueAccess(
  user: { id: string; role: Role; tokenVersion: number; mustChangePassword: boolean },
  sessionId: string,
  s: TokenSettings,
): Promise<{ token: string; expiresAt: Date }> {
  return accessFor(user, sessionId, s);
}
