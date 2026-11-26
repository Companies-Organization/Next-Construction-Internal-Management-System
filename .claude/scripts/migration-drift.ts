/**
 * Migration drift check for gates.sh. Uses the owner's running dev DB; never starts one.
 * Exit codes: 0 = in sync, 1 = drift (entities differ from DB), 2 = migrations not yet applied,
 * 3 = DB not reachable (gates.sh reports SKIP).
 * Run: npx tsx --conditions=react-server .claude/scripts/migration-drift.ts
 */
import type { DataSource } from 'typeorm';
import { openDataSource } from '../../scripts/_db';

async function main(): Promise<number> {
  let ds: DataSource;
  try {
    ds = await openDataSource();
  } catch (err) {
    const e = err as { message?: string; code?: string };
    console.log(`DB not reachable: ${e.message || e.code || String(err)}`);
    return 3;
  }
  try {
    if (await ds.showMigrations()) {
      console.log('Migrations are waiting to be applied. Run: npm run db:migrate');
      return 2;
    }
    const log = await ds.driver.createSchemaBuilder().log();
    if (log.upQueries.length === 0) {
      console.log('Entities and database are in sync.');
      return 0;
    }
    console.log(`Drift: ${log.upQueries.length} statement(s) needed. Generate a migration:`);
    for (const q of log.upQueries.slice(0, 10)) console.log(`  ${q.query.slice(0, 160)}`);
    return 1;
  } finally {
    await ds.destroy();
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
