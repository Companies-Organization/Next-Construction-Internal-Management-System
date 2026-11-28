/**
 * Sign-ins stay correct when two things happen at the same moment: a token refresh or a new
 * sign-in against a user change or a sign-out (test database only).
 *
 * The overlap is forced: a trigger holds a sign-in transaction just before it saves its new
 * token, until the second action is waiting too (or has finished).
 */
import { randomUUID } from 'node:crypto';
import type { DataSource, QueryRunner } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetPasswordSchema, updateUserSchema } from '@/lib/validation/user';
import { hashPassword } from '@/server/auth/password';
import { tokenSettings } from '@/server/auth/session';
import { User } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { signIn, signOutEverywhere, signOutOwnSession, signOutSession } from './auth.service';
import { issueSession, refreshSession, ROTATION_GRACE_MS } from './token.service';
import type { Actor } from './types';
import { changeOwnPassword, resetUserPassword, setUserActive, updateUser } from './user.service';

/** The advisory lock only this file uses. */
const HOLD = 727_001;
const boot: Actor = { id: randomUUID(), fullName: 'Int Test', role: 'ADMIN' };
const password = `Zz-${randomUUID()}`;
const made: string[] = [];
const client = () => ({ ip: `int-token-${randomUUID().slice(0, 12)}`, userAgent: 'int-test' });

let ds: DataSource;
let passwordHash: string;

async function newUser(): Promise<User> {
  const username = `int.token.${randomUUID().slice(0, 8)}`;
  const { id } = await ds.getRepository(User).save({
    username,
    email: null,
    fullName: 'Int Token',
    passwordHash,
    role: 'SITE_SUPERVISOR',
  });
  made.push(id);
  return ds.getRepository(User).findOneByOrFail({ id });
}

async function open(user: User) {
  const pair = await issueSession(ds, user, client(), tokenSettings());
  if (!pair) throw new Error('test sign-in was refused');
  return pair;
}

const refresh = (token: string) => refreshSession(ds, token, client(), tokenSettings());

/** The sign-ins of a user that still have a usable token. */
const liveSessions = async (user: User) =>
  (
    (await ds.query(
      `SELECT DISTINCT "sessionId" FROM refresh_tokens
        WHERE "userId" = $1 AND "revokedAt" IS NULL`,
      [user.id],
    )) as { sessionId: string }[]
  ).map((r) => r.sessionId);

const disable = (u: User) => setUserActive(ds, u.id, false, boot);
const changeRole = (u: User) =>
  updateUser(
    ds,
    updateUserSchema.parse({
      id: u.id,
      username: u.username,
      email: '',
      fullName: u.fullName,
      role: 'ACCOUNTANT',
    }),
    boot,
  );
const reset = (u: User) => {
  const next = `Zz-${randomUUID()}`;
  return resetUserPassword(
    ds,
    resetPasswordSchema.parse({ id: u.id, password: next, confirmPassword: next }),
    boot,
  );
};

/** What a sign-in leaves on the user and in the security log. */
async function signInRecord(user: User) {
  const now = await ds.getRepository(User).findOneByOrFail({ id: user.id });
  const log = (await ds.query(
    `SELECT action FROM audit_logs WHERE "entityId" = $1 ORDER BY "createdAt"`,
    [user.id],
  )) as { action: string }[];
  return {
    lastLoginAt: now.lastLoginAt,
    lockedUntil: now.lockedUntil,
    failedLoginCount: now.failedLoginCount,
    log: log.map((r) => r.action),
  };
}

/** A lock that has run out, left on the user until the next successful sign-in. */
const EXPIRED_LOCK = new Date('2026-01-01T00:00:00Z');

/** A user who mistyped the password twice before. */
async function newUserWithTwoFailures() {
  const user = await newUser();
  await ds.getRepository(User).update(user.id, { failedLoginCount: 2, lockedUntil: EXPIRED_LOCK });
  return user;
}

// ---------- Forcing the overlap ----------

function track<T>(work: Promise<T>) {
  const state = {
    done: false,
    result: work
      .then(
        (value) => ({ value, error: null }),
        (error: Error) => ({ value: null, error: error.message }),
      )
      .finally(() => {
        state.done = true;
      }),
  };
  return state;
}

const waiting = async () =>
  (
    (await ds.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    )) as [{ n: number }]
  )[0].n;

async function until(check: () => boolean | Promise<boolean>) {
  const end = Date.now() + 10_000;
  while (!(await check())) {
    if (Date.now() > end) throw new Error('the actions did not overlap');
    await new Promise((r) => setTimeout(r, 10));
  }
}

async function withRunner<T>(fn: (runner: QueryRunner) => Promise<T>): Promise<T> {
  const runner = ds.createQueryRunner();
  await runner.connect();
  try {
    return await fn(runner);
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.query(`SELECT pg_advisory_unlock_all()`);
    await runner.release();
  }
}

/** Holds `first` just before it saves its token, starts `second`, then lets both run. */
const overlap = <A, B>(first: () => Promise<A>, second: () => Promise<B>) =>
  withRunner(async (gate) => {
    await gate.query(`SELECT pg_advisory_lock($1)`, [HOLD]);
    const a = track(first());
    await until(async () => (await waiting()) >= 1);
    const b = track(second());
    await until(async () => b.done || (await waiting()) >= 2);
    await gate.query(`SELECT pg_advisory_unlock($1)`, [HOLD]);
    const [x, y] = await Promise.all([a.result, b.result]);
    return { first: x, second: y, errors: [x.error, y.error].filter(Boolean) };
  });

beforeAll(async () => {
  ds = await openTestDb();
  passwordHash = await hashPassword(password);
  await ds.query(
    `CREATE OR REPLACE FUNCTION int_hold_token_insert() RETURNS trigger LANGUAGE plpgsql AS
     $$ BEGIN PERFORM pg_advisory_xact_lock(${HOLD}); RETURN NEW; END $$`,
  );
  await ds.query(
    `CREATE OR REPLACE TRIGGER int_hold_token_insert BEFORE INSERT ON refresh_tokens
     FOR EACH ROW EXECUTE FUNCTION int_hold_token_insert()`,
  );
});

afterAll(async () => {
  await ds.query(`DROP TRIGGER IF EXISTS int_hold_token_insert ON refresh_tokens`);
  await ds.query(`DROP FUNCTION IF EXISTS int_hold_token_insert()`);
  await ds.query(`DELETE FROM refresh_tokens WHERE "userId" = ANY($1)`, [made]);
  await ds.query(
    `DELETE FROM audit_logs WHERE "userId" = ANY($1) OR "entityId" = ANY($2) OR "userId" = $3`,
    [made, made, boot.id],
  );
  await ds.query(`DELETE FROM rate_limits WHERE key LIKE '%int-token%' OR key LIKE '%int.token%'`);
  await ds.query(`DELETE FROM users WHERE id = ANY($1)`, [made]);
  await ds.destroy();
});

describe('a token refresh at the same moment as a user change', () => {
  it.each([
    ['disable', disable],
    ['role change', changeRole],
    ['password reset', reset],
  ])('has no deadlock and ends the sign-in: %s', async (_name, change) => {
    const user = await newUser();
    const session = await open(user);

    const run = await overlap(
      () => refresh(session.refreshToken),
      () => change(user),
    );

    expect(run.errors).toEqual([]);
    expect(await liveSessions(user)).toEqual([]);
  });

  it('has no deadlock and keeps only this device: own password change', async () => {
    const user = await newUser();
    const here = await open(user);
    const other = await open(user);

    const run = await overlap(
      () => refresh(other.refreshToken),
      () =>
        changeOwnPassword(
          ds,
          user.id,
          password,
          `Zz-${randomUUID()}`,
          { id: user.id, fullName: user.fullName, role: user.role },
          here.sessionId,
        ),
    );

    expect(run.errors).toEqual([]);
    expect(await liveSessions(user)).toEqual([here.sessionId]);
  });
});

describe('a sign-out at the same moment as a token refresh', () => {
  type SignOut = (user: User, session: { sessionId: string; refreshToken: string }) => unknown;

  it.each<[string, SignOut]>([
    [
      'this sign-in',
      (_u, s) => signOutSession(ds, { user: null, refreshToken: s.refreshToken, ip: null }),
    ],
    ['everywhere', (u) => signOutEverywhere(ds, u, null)],
    ['from My sessions', (u, s) => signOutOwnSession(ds, u, s.sessionId, null)],
  ])('does not leave the sign-in alive: %s', async (_name, signOut) => {
    const user = await newUser();
    const session = await open(user);

    const run = await overlap(
      () => refresh(session.refreshToken),
      async () => signOut(user, session),
    );

    expect(run.errors).toEqual([]);
    expect(await liveSessions(user)).toEqual([]);
  });
});

describe('a sign-in at the same moment as a user change', () => {
  it('is ended by a password reset that arrives while its token is being saved', async () => {
    const user = await newUser();

    const run = await overlap(
      () => issueSession(ds, user, client(), tokenSettings()),
      () => reset(user),
    );

    expect(run.errors).toEqual([]);
    expect(await liveSessions(user)).toEqual([]);
  });

  it.each([
    ['disabled', disable],
    ['given a new password', reset],
  ])('gets no token when the user was %s after the check', async (_name, change) => {
    const checked = await newUser();
    await change(checked);

    expect(await issueSession(ds, checked, client(), tokenSettings())).toBeNull();
    expect(await liveSessions(checked)).toEqual([]);
  });

  it.each([
    ['disabled', `"isActive" = false`],
    ['given a new password', `"tokenVersion" = "tokenVersion" + 1`],
  ])('answers like a failed sign-in when the user is %s meanwhile', async (_name, change) => {
    const user = await newUserWithTwoFailures();

    const result = await withRunner(async (gate) => {
      await gate.startTransaction();
      await gate.query(`UPDATE users SET ${change} WHERE id = $1`, [user.id]);
      // The password check reads the old row; saving the sign-in then waits for the gate.
      const attempt = track(signIn(ds, user.username, password, client(), tokenSettings()));
      await until(async () => (await waiting()) >= 1);
      await gate.commitTransaction();
      return attempt.result;
    });

    expect(result).toEqual({ value: { ok: false, reason: 'invalid' }, error: null });
    expect(await liveSessions(user)).toEqual([]);
    // Nothing that belongs to a successful sign-in is kept.
    expect(await signInRecord(user)).toEqual({
      lastLoginAt: null,
      lockedUntil: EXPIRED_LOCK,
      failedLoginCount: 2,
      log: ['LOGIN_FAILED'],
    });
  });
});

describe('sign-ins on their own', () => {
  it('rotate, allow a short race, and end the sign-in when an old token returns', async () => {
    const user = await newUser();
    const signedIn = await signIn(ds, user.username, password, client(), tokenSettings());
    if (!signedIn.ok) throw new Error('test sign-in failed');
    const old = signedIn.pair.refreshToken;

    const next = await refresh(old);
    expect(next.ok).toBe(true);
    expect(await refresh(old)).toEqual({ ok: false, reason: 'raced' });

    await ds.query(
      `UPDATE refresh_tokens SET "revokedAt" = now() - ($2 * interval '1 millisecond')
        WHERE "userId" = $1 AND "revokedReason" = 'ROTATED'`,
      [user.id, ROTATION_GRACE_MS + 1000],
    );
    expect(await refresh(old)).toEqual({ ok: false, reason: 'reused' });
    expect(await liveSessions(user)).toEqual([]);
  });

  it('end only what was signed out', async () => {
    const user = await newUser();
    const stranger = await newUser();
    const [a, b, c] = [await open(user), await open(user), await open(user)];

    await signOutSession(ds, { user: null, refreshToken: a.refreshToken, ip: null });
    expect((await liveSessions(user)).sort()).toEqual([b.sessionId, c.sessionId].sort());

    expect(await signOutOwnSession(ds, stranger, b.sessionId, null)).toBe(false);
    expect(await signOutOwnSession(ds, user, b.sessionId, null)).toBe(true);
    expect(await liveSessions(user)).toEqual([c.sessionId]);

    expect(await signOutEverywhere(ds, user, null)).toBe(1);
    expect(await liveSessions(user)).toEqual([]);
  });

  it('record a successful sign-in and clear earlier failures', async () => {
    const user = await newUserWithTwoFailures();

    const result = await signIn(ds, user.username, password, client(), tokenSettings());

    expect(result.ok).toBe(true);
    expect(await signInRecord(user)).toEqual({
      lastLoginAt: expect.any(Date),
      lockedUntil: null,
      failedLoginCount: 0,
      log: ['LOGIN'],
    });
  });

  it('count wrong passwords and lock the account', async () => {
    const user = await newUser();
    const wrong = () => signIn(ds, user.username, 'not-the-password', client(), tokenSettings());

    for (let i = 1; i < 5; i++) expect(await wrong()).toEqual({ ok: false, reason: 'invalid' });
    expect(await wrong()).toMatchObject({ ok: false, reason: 'locked' });
    expect(await signIn(ds, user.username, password, client(), tokenSettings())).toMatchObject({
      ok: false,
      reason: 'locked',
    });

    expect(await signInRecord(user)).toEqual({
      lastLoginAt: null,
      lockedUntil: expect.any(Date),
      failedLoginCount: 0,
      log: [...Array<string>(4).fill('LOGIN_FAILED'), 'ACCOUNT_LOCKED'],
    });
  });

  it('save no session when the sign-in cannot be recorded', async () => {
    const user = await newUser();
    const cannotRecord = async () => {
      throw new Error('not recorded');
    };

    await expect(issueSession(ds, user, client(), tokenSettings(), cannotRecord)).rejects.toThrow(
      'not recorded',
    );
    expect(await liveSessions(user)).toEqual([]);
  });

  it('refuse a refresh once the user is disabled', async () => {
    const user = await newUser();
    const session = await open(user);
    await disable(user);

    expect(await refresh(session.refreshToken)).toEqual({ ok: false, reason: 'revoked' });
  });
});
