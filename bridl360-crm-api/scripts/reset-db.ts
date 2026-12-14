/**
 * Development only: resets the database to a clean simplified schema and flushes Redis.
 *
 *   npm run db:reset -- --yes
 *
 * Afterwards: `npm run seed` for the 4 Bridl360 projects and `npm run create-admin`.
 */
import { Redis } from 'ioredis';
import pg from 'pg';
import { loadEnv } from '../src/config/env.js';
import { migrate } from '../src/db/migrate.js';

const env = loadEnv();
if (env.NODE_ENV === 'production') {
  console.error('Refusing to run: NODE_ENV is production.');
  process.exit(1);
}
if (!process.argv.includes('--yes')) {
  console.error(`This resets every table in ${new URL(env.DATABASE_URL).pathname.slice(1)}.\nRun again with --yes to go ahead:  npm run db:reset -- --yes`);
  process.exit(1);
}

const client = new pg.Client({ connectionString: env.DATABASE_URL });
await client.connect();
await client.query('drop schema public cascade; create schema public;');
await client.end();

await migrate(env.DATABASE_URL);

const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });
await redis.flushdb();
await redis.quit();

console.log('Database reset complete. Next: npm run seed && npm run create-admin');
