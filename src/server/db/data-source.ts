import 'server-only';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { env } from '@/server/config/env';
import { entities } from '@/server/entities';
import { buildDataSourceOptions } from './options';

/**
 * One DataSource per loaded copy of the entity classes, cached on globalThis.
 *
 * TypeORM matches entities by class identity. In production there is exactly one
 * copy, so this is a single DataSource. In `next dev`, routes are compiled
 * separately and hot reload re-creates classes, so each copy needs its own
 * DataSource; old ones are closed once more than a few exist.
 */
type Cache = Map<readonly unknown[], Promise<DataSource>>;
const g = globalThis as unknown as { __nextconDataSources?: Cache };
const cache: Cache = (g.__nextconDataSources ??= new Map());
const MAX_DEV_SOURCES = 6;

export function getDataSource(): Promise<DataSource> {
  const existing = cache.get(entities);
  if (existing) return existing;

  const options = buildDataSourceOptions(env().DATABASE_URL);
  const isDev = env().NODE_ENV !== 'production';
  const ds = new DataSource(
    isDev ? { ...options, extra: { ...(options.extra as object), max: 3 } } : options,
  );
  const ready = ds.initialize().catch((err: unknown) => {
    cache.delete(entities);
    throw err;
  });
  cache.set(entities, ready);

  while (cache.size > MAX_DEV_SOURCES) {
    const [oldestKey, oldest] = cache.entries().next().value as [
      readonly unknown[],
      Promise<DataSource>,
    ];
    cache.delete(oldestKey);
    void oldest.then((d) => d.destroy()).catch(() => undefined);
  }
  return ready;
}
