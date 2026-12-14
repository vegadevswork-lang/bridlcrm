import { boot, SITE_KEY, type Ctx } from './helpers.js';

let ctx: Ctx;
beforeAll(async () => {
  process.env.TRUST_PROXY = '2';
  ctx = await boot();
});
afterAll(async () => {
  delete process.env.TRUST_PROXY;
  await ctx?.app.close();
});

describe('hosting', () => {
  it('serves /v1/client-config as a JS script with siteKey', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/v1/client-config' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.body).toBe(`window.B360 = ${JSON.stringify({ siteKey: SITE_KEY })};\n`);
  });

  it('checks /health for database and redis', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, database: true, redis: true });
  });
});
