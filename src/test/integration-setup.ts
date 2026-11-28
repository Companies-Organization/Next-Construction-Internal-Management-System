/**
 * Global setup for integration tests (vitest.integration.mts): refuses any database other
 * than the test one, then applies every migration to it.
 */
export const TEST_DB_MARK = /@(localhost|127\.0\.0\.1):5434\/nextcon_test(\?|$)/;

export function assertTestDatabase(url: string | undefined): string {
  if (!url || !TEST_DB_MARK.test(url)) {
    throw new Error(
      'Integration tests only run against the test database (localhost:5434/nextcon_test). ' +
        'Check .env.test, then: npm run test:db:up',
    );
  }
  return url;
}

export default async function setup(): Promise<void> {
  Object.assign(process.env, { NODE_ENV: 'test' });
  const { openDataSource } = await import('../../scripts/_db');
  assertTestDatabase(process.env.DATABASE_URL);
  let ds;
  try {
    ds = await openDataSource();
  } catch (err) {
    const e = err as { message?: string; code?: string };
    throw new Error(
      `Test database not reachable (${e.message || e.code}). Start it: npm run test:db:up`,
    );
  }
  try {
    await ds.runMigrations({ transaction: 'each' });
  } finally {
    await ds.destroy();
  }
}
