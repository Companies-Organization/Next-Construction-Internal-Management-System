/**
 * Encrypted backup of the database (Neon) and the uploaded files (Cloudinary).
 *
 *   npm run backup
 *
 * A file already in the backup is never downloaded again or deleted: uploads never change.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { listCloudinaryKeys } from '../src/server/backup/cloudinary-list';
import { decrypt, encrypt } from '../src/server/backup/crypto';
import { CloudinaryStorage } from '../src/server/storage/storage';
import { backupDir, backupPassword, pgEnv } from './_backup';
import { loadEnvFiles } from './_env';

const KEEP_DUMPS = 30;

/** Written under another name first, so a stopped run never leaves half a file. */
function save(file: string, plain: Buffer, password: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, encrypt(plain, password));
  renameSync(`${file}.tmp`, file);
}

/** One password for the whole folder: a different one would leave files nobody can open. */
function checkPassword(dir: string, password: string): void {
  const file = path.join(dir, 'password-check.enc');
  if (existsSync(file)) decrypt(readFileSync(file), password);
  else save(file, Buffer.from('ok'), password);
}

function backupDatabase(dir: string, password: string): void {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const dump = execFileSync('pg_dump', ['--format=custom', '--no-owner'], {
    env: pgEnv(url),
    maxBuffer: 1024 * 1024 * 1024,
  });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
  const dbDir = path.join(dir, 'database');
  save(path.join(dbDir, `db-${stamp}.dump.enc`), dump, password);
  const old = readdirSync(dbDir)
    .filter((n) => /^db-.*\.dump\.enc$/.test(n))
    .sort()
    .slice(0, -KEEP_DUMPS);
  for (const n of old) rmSync(path.join(dbDir, n));
  console.log(`Database saved (${dump.length} bytes).`);
}

async function backupFiles(dir: string, password: string): Promise<void> {
  const cfg = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    apiKey: process.env.CLOUDINARY_API_KEY ?? '',
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
  };
  if (!cfg.cloudName || !cfg.apiKey || !cfg.apiSecret) {
    console.log('Files skipped: the CLOUDINARY_ settings are not set.');
    return;
  }
  const store = new CloudinaryStorage(cfg);
  let added = 0;
  let failed = 0;
  const keys = await listCloudinaryKeys(cfg);
  for (const key of keys) {
    const file = path.join(dir, 'files', `${key}.enc`);
    if (existsSync(file)) continue;
    try {
      save(file, await store.get(key), password);
      added++;
    } catch (err) {
      failed++;
      console.error(`Could not back up ${key}: ${(err as Error).message}`);
    }
  }
  console.log(`Files: ${keys.length} in Cloudinary, ${added} new, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

async function main(): Promise<void> {
  loadEnvFiles();
  const dir = backupDir();
  const password = backupPassword();
  mkdirSync(dir, { recursive: true });
  checkPassword(dir, password);
  console.log(`Backup started ${new Date().toLocaleString('en-GB')}`);
  backupDatabase(dir, password);
  await backupFiles(dir, password);
  console.log('Backup finished.');
}

main().catch((err: unknown) => {
  console.error(`Backup FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
