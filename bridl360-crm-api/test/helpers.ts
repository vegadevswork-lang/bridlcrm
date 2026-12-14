import type { NestNodeApplication } from '@nestjs/platform-node';
import type { Redis } from 'ioredis';
import { hashPassword } from '../src/auth/password.js';
import { REDIS } from '../src/common/tokens.js';
import { KYSELY, type DB } from '../src/db/db.js';
import { createApp } from '../src/main.js';

export interface Ctx {
  app: NestNodeApplication;
  db: DB;
  users: Record<'admin' | 'sales', { id: string; email: string; password: string }>;
}

export const SITE_KEY = 'test-site-key-0123456789';

export async function boot(): Promise<Ctx> {
  const app = await createApp();
  await app.init();
  const db = app.get<DB>(KYSELY);
  await (app.get(REDIS) as Redis).flushdb();

  await db.deleteFrom('lead_notes').execute();
  await db.deleteFrom('lead_history').execute();
  await db.deleteFrom('leads').execute();
  await db.deleteFrom('properties').execute();
  await db.deleteFrom('refresh_tokens').execute();
  await db.deleteFrom('users').execute();

  const password = 'Correct-horse-42';
  const hash = await hashPassword(password);
  const mk = async (name: string, email: string, role: 'admin' | 'sales') =>
    (await db.insertInto('users').values({ name, email, role, password_hash: hash }).returning('id').executeTakeFirstOrThrow()).id;

  const users = {
    admin: { id: await mk('Admin', 'admin@test.local', 'admin'), email: 'admin@test.local', password },
    sales: { id: await mk('Kiran', 'kiran@test.local', 'sales'), email: 'kiran@test.local', password },
  };
  return { app, db, users };
}

export async function login(ctx: Ctx, who: keyof Ctx['users']) {
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/v1/auth/login',
    payload: { email: ctx.users[who].email, password: ctx.users[who].password },
  });
  if (res.statusCode !== 200) throw new Error(`login failed: ${res.statusCode} ${res.body}`);
  return { token: res.json().accessToken as string, cookie: String(res.headers['set-cookie']) };
}
