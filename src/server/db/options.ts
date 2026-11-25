import 'reflect-metadata';
import type { DataSourceOptions } from 'typeorm';
import { entities } from '@/server/entities';
import { migrations } from '@/server/migrations';

export function buildDataSourceOptions(databaseUrl: string): DataSourceOptions {
  return {
    type: 'postgres',
    url: databaseUrl,
    entities,
    migrations,
    synchronize: false,
    migrationsRun: false,
    migrationsTableName: 'typeorm_migrations',
    logging: ['error', 'warn', 'migration'],
    extra: { max: 10, options: '-c timezone=Asia/Colombo' },
  };
}
