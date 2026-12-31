/** Shared by the backup commands: where backups live and the password that opens them. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/** BACKUP_DIR, or a `nextcon-backup` folder in Google Drive for desktop. */
export function backupDir(): string {
  if (process.env.BACKUP_DIR) return path.resolve(process.env.BACKUP_DIR);
  const cloud = path.join(homedir(), 'Library', 'CloudStorage');
  const drives = (existsSync(cloud) ? readdirSync(cloud) : [])
    .filter((n) => n.startsWith('GoogleDrive-'))
    .map((n) => path.join(cloud, n, 'My Drive'))
    .filter((p) => existsSync(p));
  if (drives.length !== 1)
    throw new Error(
      drives.length
        ? 'More than one Google Drive account found. Set BACKUP_DIR in .env to the folder to use.'
        : 'Google Drive for desktop was not found. Install it and sign in, or set BACKUP_DIR.',
    );
  return path.join(drives[0]!, 'nextcon-backup');
}

/** Kept in the macOS Keychain, so it is never written in a file of this project. */
export function backupPassword(): string {
  if (process.env.BACKUP_PASSWORD) return process.env.BACKUP_PASSWORD;
  try {
    return execFileSync('security', ['find-generic-password', '-s', 'nextcon-backup', '-w'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).replace(/\n$/, '');
  } catch {
    throw new Error(
      'No backup password yet. Run: security add-generic-password -a nextcon -s nextcon-backup -w',
    );
  }
}

/** Connection settings for pg_dump, so the database password is not in its command line. */
export function pgEnv(databaseUrl: string): NodeJS.ProcessEnv {
  const u = new URL(databaseUrl);
  return {
    ...process.env,
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.slice(1),
    PGSSLMODE: u.searchParams.get('sslmode') ?? 'prefer',
  };
}
