/**
 * Compares entities with the live database and writes a migration for the difference,
 * then registers it in src/server/migrations/index.ts.
 * Usage: npm run db:migration:generate -- AddAssets
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openDataSource } from './_db';

const MIGRATIONS_DIR = path.join(process.cwd(), 'src/server/migrations');

function esc(q: string): string {
  return q.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

export function registerMigration(className: string, fileBase: string): void {
  const indexPath = path.join(MIGRATIONS_DIR, 'index.ts');
  let src = readFileSync(indexPath, 'utf8');
  const importLine = `import { ${className} } from './${fileBase}';\n`;
  src = importLine + src;
  src = src.replace(/export const migrations = \[([\s\S]*?)\];/, (_m, inner: string) => {
    const items = inner
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    items.push(className);
    return `export const migrations = [\n${items.map((i) => `  ${i},`).join('\n')}\n];`;
  });
  writeFileSync(indexPath, src);
}

async function main(): Promise<void> {
  const name = process.argv[2];
  if (!name || !/^[A-Z][A-Za-z0-9]+$/.test(name)) {
    throw new Error('Give a PascalCase name, e.g. npm run db:migration:generate -- AddAssets');
  }
  const ds = await openDataSource();
  try {
    const log = await ds.driver.createSchemaBuilder().log();
    if (log.upQueries.length === 0) {
      console.log('No changes in entities; nothing to generate.');
      return;
    }
    const ts = Date.now();
    const className = `${name}${ts}`;
    const fileBase = `${ts}-${name}`;
    // An enum shared by several tables is emitted once per table by TypeORM; create it once,
    // and in down() drop it only after the last table that uses it.
    const typeKey = (q: string) =>
      /^(CREATE|DROP) TYPE "public"\."(\w+)"/.exec(q)?.slice(1).join(':');
    const seenUp = new Set<string>();
    const upQ = log.upQueries
      .map((q) => q.query)
      .filter((q) => {
        const k = typeKey(q);
        if (!k) return true;
        if (seenUp.has(k)) return false;
        seenUp.add(k);
        return true;
      });
    const downOrdered = [...log.downQueries].reverse().map((q) => q.query);
    const lastDrop = new Map<string, number>();
    downOrdered.forEach((q, i) => {
      const k = typeKey(q);
      if (k) lastDrop.set(k, i);
    });
    const downQ = downOrdered.filter((q, i) => {
      const k = typeKey(q);
      return !k || lastDrop.get(k) === i;
    });
    const up = upQ.map((q) => `    await queryRunner.query(\`${esc(q)}\`);`).join('\n');
    const down = downQ.map((q) => `    await queryRunner.query(\`${esc(q)}\`);`).join('\n');
    const body = `import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ${className} implements MigrationInterface {
  name = '${className}';

  public async up(queryRunner: QueryRunner): Promise<void> {
${up}
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
${down}
  }
}
`;
    writeFileSync(path.join(MIGRATIONS_DIR, `${fileBase}.ts`), body);
    registerMigration(className, fileBase);
    console.log(`Created src/server/migrations/${fileBase}.ts`);
  } finally {
    await ds.destroy();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
