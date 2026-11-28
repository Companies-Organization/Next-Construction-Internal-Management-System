/** Opens the test database for an integration test (never any other database). */
import type { DataSource } from 'typeorm';
import { openDataSource } from '../../scripts/_db';
import { assertTestDatabase } from './integration-setup';

export async function openTestDb(): Promise<DataSource> {
  assertTestDatabase(process.env.DATABASE_URL);
  return openDataSource();
}
