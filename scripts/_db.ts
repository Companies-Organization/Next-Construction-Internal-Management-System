import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/server/db/options';
import { loadEnvFiles } from './_env';

loadEnvFiles();

export async function openDataSource(): Promise<DataSource> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');
  const ds = new DataSource(buildDataSourceOptions(url));
  return ds.initialize();
}
