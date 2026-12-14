import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { loadEnv } from '../config/env.js';
import { pgClientConfig } from './db.js';

const PROJECT_ROOT = path.resolve(import.meta.dirname, import.meta.dirname.includes(`${path.sep}dist${path.sep}`) ? '../../..' : '../..');
const MIGRATIONS_DIR = path.join(PROJECT_ROOT, 'db/migrations');

/** Applies db/migrations/*.sql in name order inside an advisory lock. */
export async function migrate(connectionString: string, log: (m: string) => void = console.log): Promise<string[]> {
  const client = new pg.Client(pgClientConfig(connectionString));
  await client.connect();
  const applied: string[] = [];
  try {
    await client.query('select pg_advisory_lock(727001)');
    await client.query(`create table if not exists schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`);
    const done = new Set((await client.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name));
    if (done.has('0001_init.sql')) {
      const check = await client.query(
        `select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leads' and column_name = 'details'`,
      );
      if (!check.rowCount) {
        throw new Error('Legacy pre-refactor schema detected. Run `npm run db:reset -- --yes`, then `npm run seed` and `npm run create-admin`.');
      }
    }
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query('insert into schema_migrations (name) values ($1)', [file]);
        await client.query('commit');
      } catch (err) {
        await client.query('rollback');
        throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
      }
      applied.push(file);
      log(`applied ${file}`);
    }
    if (!applied.length) log('database is up to date');
  } finally {
    await client.query('select pg_advisory_unlock(727001)').catch(() => undefined);
    await client.end();
  }
  return applied;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = loadEnv();
  migrate(env.DATABASE_URL).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
