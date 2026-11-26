/**
 * Test users for live tests against the owner's dev database (never production).
 *
 *   npx tsx --conditions=react-server .claude/scripts/live/test-users.ts create
 *   npx tsx --conditions=react-server .claude/scripts/live/test-users.ts remove
 *
 * create: makes (or resets) `live.admin` (ADMIN) and `live.viewer` (SITE_SUPERVISOR) with new
 * random passwords, and writes them to .claude/logs/live-users.json (git-ignored, mode 600)
 * for token.sh. Passwords are not printed.
 * remove: deletes both users (their sign-ins go with them) and the credentials file.
 * Audit rows they produced stay, as all audit history does.
 */
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Role } from '../../../src/lib/auth/roles';
import { hashPassword } from '../../../src/server/auth/password';
import { User } from '../../../src/server/entities';
import { openDataSource } from '../../../scripts/_db';

const USERS: { username: string; fullName: string; role: Role }[] = [
  { username: 'live.admin', fullName: 'Live Test Admin', role: 'ADMIN' },
  { username: 'live.viewer', fullName: 'Live Test Viewer', role: 'SITE_SUPERVISOR' },
];
const OUT = path.join(process.cwd(), '.claude/logs/live-users.json');

async function main() {
  const cmd = process.argv[2];
  if (cmd !== 'create' && cmd !== 'remove') throw new Error('Use: create | remove');
  const url = process.env.DATABASE_URL ?? '';
  if (!/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('DATABASE_URL is not a local database; refusing to touch it.');
  }
  const ds = await openDataSource();
  try {
    const repo = ds.getRepository(User);
    if (cmd === 'remove') {
      const res = await repo.delete(USERS.map((u) => ({ username: u.username })));
      if (existsSync(OUT)) rmSync(OUT);
      console.log(`Removed ${res.affected ?? 0} test user(s).`);
      return;
    }
    const creds: Record<string, { username: string; password: string; role: Role }> = {};
    for (const u of USERS) {
      const password = `Lt-${randomBytes(12).toString('base64url')}`;
      const passwordHash = await hashPassword(password);
      const existing = await repo.findOne({ where: { username: u.username } });
      if (existing) {
        await repo.update(existing.id, {
          passwordHash,
          role: u.role,
          isActive: true,
          mustChangePassword: false,
          failedLoginCount: 0,
          lockedUntil: null,
          tokenVersion: existing.tokenVersion + 1,
        });
      } else {
        await repo.insert({
          username: u.username,
          fullName: u.fullName,
          email: null,
          passwordHash,
          role: u.role,
          isActive: true,
          mustChangePassword: false,
        });
      }
      creds[u.role === 'ADMIN' ? 'admin' : 'viewer'] = {
        username: u.username,
        password,
        role: u.role,
      };
    }
    mkdirSync(path.dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify(creds, null, 2));
    chmodSync(OUT, 0o600);
    console.log(`Test users ready: ${USERS.map((u) => u.username).join(', ')}`);
    console.log(`Credentials: ${path.relative(process.cwd(), OUT)}`);
  } finally {
    await ds.destroy();
  }
}

main().catch((err: { message?: string; code?: string }) => {
  const why = err.message || err.code || String(err);
  console.error(
    why === 'ECONNREFUSED' ? 'Database not reachable. Ask the owner to start it.' : why,
  );
  process.exit(1);
});
