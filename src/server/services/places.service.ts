import 'server-only';
import type { DataSource } from 'typeorm';

/** Sri Lankan cities already used anywhere, for the city suggestions box. */
export async function listKnownCities(ds: DataSource): Promise<string[]> {
  const rows: { city: string }[] = await ds.query(
    `SELECT city FROM employees WHERE "deletedAt" IS NULL
     UNION
     SELECT city FROM clients WHERE "deletedAt" IS NULL AND "countryCode" = 'LK' AND city IS NOT NULL
     UNION
     SELECT city FROM suppliers WHERE "deletedAt" IS NULL
     ORDER BY city LIMIT 1000`,
  );
  return rows.map((r) => r.city);
}
