/**
 * Decrypts the backup so it can be looked at or restored.
 *
 *   npm run backup:open              into ~/Desktop/nextcon-restore
 *   npm run backup:open -- <folder>
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { decrypt } from '../src/server/backup/crypto';
import { backupDir, backupPassword } from './_backup';
import { loadEnvFiles } from './_env';

function main(): void {
  loadEnvFiles();
  const from = backupDir();
  const to = path.resolve(process.argv[2] ?? path.join(homedir(), 'Desktop', 'nextcon-restore'));
  const password = backupPassword();
  const names = (readdirSync(from, { recursive: true }) as string[])
    .filter((n) => n.endsWith('.enc') && n !== 'password-check.enc')
    .sort();
  for (const name of names) {
    const out = path.join(to, name.slice(0, -'.enc'.length));
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, decrypt(readFileSync(path.join(from, name)), password), { mode: 0o600 });
  }
  const latest = names.filter((n) => n.endsWith('.dump.enc')).at(-1);
  if (latest) {
    // The newest database copy also as readable text.
    execFileSync('pg_restore', [
      '--no-owner',
      '--file',
      path.join(to, 'database-latest.sql'),
      path.join(to, latest.slice(0, -'.enc'.length)),
    ]);
  }
  console.log(`Opened ${names.length} files into ${to}`);
  console.log('These copies are NOT encrypted. Delete the folder when you have finished.');
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
