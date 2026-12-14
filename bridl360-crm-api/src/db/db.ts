import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Database } from './schema.js';

// int8 (bigint) comes back as string by default; our ids and rupee amounts fit safely in a JS number.
pg.types.setTypeParser(20, (v) => Number(v));

export type DB = Kysely<Database>;
export const KYSELY = Symbol('KYSELY');

/** Enables TLS with Render's cert when connecting to an external Render Postgres URL. */
export function pgClientConfig(connectionString: string) {
  const needsSsl = /\.render\.com\b/i.test(connectionString) && !/sslmode=/i.test(connectionString);
  return {
    connectionString,
    ...(needsSsl && { ssl: { rejectUnauthorized: false } }),
  };
}

export function createDb(connectionString: string, max = 20): DB {
  const pool = new pg.Pool({
    ...pgClientConfig(connectionString),
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    statement_timeout: 15_000,
    application_name: 'bridl360-crm-api',
  });
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
