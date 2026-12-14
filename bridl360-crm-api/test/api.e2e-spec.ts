import { randomUUID } from 'node:crypto';
import { boot, login, SITE_KEY, type Ctx } from './helpers.js';

let ctx: Ctx;
beforeAll(async () => {
  ctx = await boot();
});
afterAll(async () => {
  await ctx.app.close();
});

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
let ip = 0;
const website = (body: Record<string, unknown>, key = SITE_KEY, remoteAddress = `10.0.${Math.floor(++ip / 250)}.${ip % 250}`) =>
  ctx.app.inject({ method: 'POST', url: '/v1/ingest/website', remoteAddress, headers: { 'x-site-key': key }, payload: { consent: true, ...body } });

describe('auth', () => {
  it('rejects requests without a token', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/v1/leads' })).statusCode).toBe(401);
  });

  it('rejects a wrong password with the same message as an unknown email', async () => {
    const a = await ctx.app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'admin@test.local', password: 'wrong-password-1' } });
    const b = await ctx.app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'nobody@test.local', password: 'wrong-password-1' } });
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json().message).toBe(b.json().message);
  });

  it('rotates refresh tokens and revokes the login when an old one is reused', async () => {
    const { cookie } = await login(ctx, 'sales');
    const first = await ctx.app.inject({ method: 'POST', url: '/v1/auth/refresh', headers: { cookie } });
    expect(first.statusCode).toBe(200);
    const newCookie = String(first.headers['set-cookie']);
    expect((await ctx.app.inject({ method: 'POST', url: '/v1/auth/refresh', headers: { cookie } })).statusCode).toBe(401);
    expect((await ctx.app.inject({ method: 'POST', url: '/v1/auth/refresh', headers: { cookie: newCookie } })).statusCode).toBe(401);
  });

  it('sets the refresh cookie httpOnly and SameSite=Strict', async () => {
    const { cookie } = await login(ctx, 'sales');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('keeps sales users out of admin routes', async () => {
    const { token } = await login(ctx, 'sales');
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/v1/users',
      headers: auth(token),
      payload: { name: 'X', email: 'x@test.local', role: 'admin', password: 'Password1234' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('website ingest & unified leads', () => {
  it('enforces site key, consent, and valid payload', async () => {
    expect((await website({ name: 'A', phone: '9876500001' }, 'wrong-key-wrong-key')).statusCode).toBe(401);
    expect((await website({ name: 'A', phone: '9876500001', consent: false })).statusCode).toBe(400);
    expect((await website({ phone: '9876500001' })).statusCode).toBe(400);
  });

  it('limits one IP to 10 forms a minute', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) {
      codes.push((await website({ name: 'Flood', phone: '9876500009' }, SITE_KEY, '203.0.113.7')).statusCode);
    }
    expect(codes.slice(0, 10).every((c) => c === 202)).toBe(true);
    expect(codes[10]).toBe(429);
  });

  it('accepts bots silently via honeypot without storing anything', async () => {
    const before = await ctx.db.selectFrom('leads').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirstOrThrow();
    const res = await website({ name: 'Bot', phone: '9876500002', consent: false, company_website: 'http://spam.example' });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ accepted: true });
    const after = await ctx.db.selectFrom('leads').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirstOrThrow();
    expect(Number(after.n)).toBe(Number(before.n));
  });

  it('supports CORS preflight for configured website origins', async () => {
    const res = await ctx.app.inject({
      method: 'OPTIONS',
      url: '/v1/ingest/website',
      headers: {
        origin: 'https://bridl.vercel.app',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,x-site-key',
      },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://bridl.vercel.app');
    expect(String(res.headers['access-control-allow-headers']).toLowerCase()).toContain('x-site-key');
  });

  it('handles all 3 website payloads and returns 202 { accepted: true }', async () => {
    await ctx.db
      .insertInto('properties')
      .values({ code: 'BRIGADE-BARCELONA', title: 'Brigade Barcelona', location: 'Kokapet', type: 'apartment', bhk: '3 & 4 BHK', price: 0 })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();

    const pRes = await website({
      formType: 'project_enquiry',
      name: 'Sravani',
      email: 'sravani@example.com',
      phone: '+91 98765 22222',
      projectId: 'brigade-barcelona',
      projectName: 'Brigade Barcelona',
      location: 'Kokapet',
      page: '/projects/brigade-barcelona',
    });
    expect(pRes.statusCode).toBe(202);
    expect(pRes.json()).toEqual({ accepted: true });

    const cRes = await website({
      formType: 'consultation',
      name: 'Anil Kumar',
      email: 'anil@example.com',
      countryCode: '+971',
      phone: '50 123 4567',
      location: 'Kokapet',
      budgetRange: '1.3-3',
      bhk: '3 BHK',
      propertyType: 'Apartments',
      page: '/contact',
    });
    expect(cRes.statusCode).toBe(202);
    expect(cRes.json()).toEqual({ accepted: true });

    const cbRes = await website({
      formType: 'callback',
      name: 'Ravi',
      phone: '9876522333',
      message: 'Asked the chat assistant: 3 BHK in Kokapet',
    });
    expect(cbRes.statusCode).toBe(202);
    expect(cbRes.json()).toEqual({ accepted: true });

    const projLead = await ctx.db.selectFrom('leads').selectAll().where('phone', '=', '+919876522222').executeTakeFirstOrThrow();
    expect(projLead).toMatchObject({
      name: 'Sravani',
      source: 'project_enquiry',
      summary: 'Brigade Barcelona · Kokapet',
      status: 'new',
    });
    expect(projLead.details).toMatchObject({ projectId: 'brigade-barcelona', projectName: 'Brigade Barcelona', location: 'Kokapet' });

    const consultLead = await ctx.db.selectFrom('leads').selectAll().where('phone', '=', '+971501234567').executeTakeFirstOrThrow();
    expect(consultLead).toMatchObject({
      name: 'Anil Kumar',
      source: 'consultation',
      summary: 'Apartments · 3 BHK · ₹1.3 Cr – ₹3 Cr · Kokapet',
      status: 'new',
    });
    expect(consultLead.details).toMatchObject({ countryCode: '+971', budgetRange: '1.3-3', budgetLabel: '₹1.3 Cr – ₹3 Cr', bhk: '3 BHK', propertyType: 'Apartments' });

    const cbLead = await ctx.db.selectFrom('leads').selectAll().where('phone', '=', '+919876522333').executeTakeFirstOrThrow();
    expect(cbLead).toMatchObject({
      name: 'Ravi',
      source: 'callback',
      summary: 'Chatbot callback: 3 BHK in Kokapet',
      status: 'new',
    });
    expect(cbLead.details).toMatchObject({ message: 'Asked the chat assistant: 3 BHK in Kokapet' });
  });

  it('deduplicates by normalized phone and handles submissionId retries + concurrent requests', async () => {
    const submissionId = randomUUID();
    await website({ formType: 'callback', name: 'Priya Reddy', phone: '+91 98765 11111', message: 'Asked the chat assistant: Tellapur villas', submissionId });
    // Exact retry with same submissionId should not add another enquiry
    await website({ formType: 'callback', name: 'Priya Reddy', phone: '9876511111', message: 'Asked the chat assistant: Tellapur villas', submissionId });
    // New enquiry from same phone appends to details & history
    await website({ formType: 'project_enquiry', name: 'Priya Reddy', phone: '09876511111', email: 'priya@example.com', projectId: 'brigade-barcelona', projectName: 'Brigade Barcelona', location: 'Kokapet' });

    const rows = await ctx.db.selectFrom('leads').selectAll().where('phone', '=', '+919876511111').execute();
    expect(rows).toHaveLength(1);
    const lead = rows[0];
    expect(lead.source).toBe('project_enquiry');
    expect(lead.summary).toBe('Brigade Barcelona · Kokapet');
    expect(lead.email).toBe('priya@example.com');
    const enquiries = (lead.details as { enquiries: unknown[] }).enquiries;
    expect(enquiries).toHaveLength(2);

    const history = await ctx.db.selectFrom('lead_history').selectAll().where('lead_id', '=', lead.id).orderBy('id').execute();
    expect(history.map((h) => h.kind)).toEqual(['created', 'enquiry']);

    // Concurrent race on a fresh phone creates only 1 lead
    await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        website({ formType: 'callback', name: `Race ${i}`, phone: '9876533333', message: `Question ${i}` }),
      ),
    );
    const raced = await ctx.db.selectFrom('leads').selectAll().where('phone', '=', '+919876533333').execute();
    expect(raced).toHaveLength(1);
    expect((raced[0].details as { enquiries: unknown[] }).enquiries).toHaveLength(5);
  });
});

describe('CRM dashboard API (leads, notes, status history, properties)', () => {
  it('filters by source/status/search, updates status with history, and adds notes', async () => {
    const { token } = await login(ctx, 'admin');

    const stats = await ctx.app.inject({ method: 'GET', url: '/v1/leads/stats', headers: auth(token) });
    expect(stats.statusCode).toBe(200);
    expect(stats.json().total).toBeGreaterThanOrEqual(5);

    const callbacks = await ctx.app.inject({ method: 'GET', url: '/v1/leads?source=callback', headers: auth(token) });
    expect(callbacks.statusCode).toBe(200);
    expect(callbacks.json().items.every((l: { source: string }) => l.source === 'callback')).toBe(true);

    const search = await ctx.app.inject({ method: 'GET', url: '/v1/leads?q=11111', headers: auth(token) });
    expect(search.json().items).toHaveLength(1);
    const id = search.json().items[0].id as number;

    const patch = await ctx.app.inject({ method: 'PATCH', url: `/v1/leads/${id}`, headers: auth(token), payload: { status: 'site_visit' } });
    expect(patch.statusCode).toBe(200);
    expect(patch.json().status).toBe('site_visit');

    const note = await ctx.app.inject({ method: 'POST', url: `/v1/leads/${id}/notes`, headers: auth(token), payload: { body: 'Confirmed visit for Sunday 11 AM' } });
    expect(note.statusCode).toBe(201);

    const detail = await ctx.app.inject({ method: 'GET', url: `/v1/leads/${id}`, headers: auth(token) });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().notes).toHaveLength(1);
    expect(detail.json().history.map((h: { kind: string }) => h.kind)).toContain('status');
    expect(detail.json().history.map((h: { kind: string }) => h.kind)).toContain('note');
  });

  it('supports property CRUD with price 0', async () => {
    const { token } = await login(ctx, 'admin');
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/v1/properties',
      headers: auth(token),
      payload: { code: 'prestige-golden-grove', title: 'Prestige Golden Grove', location: 'Tellapur', type: 'apartment', bhk: '2, 3 & 4 BHK', price: 0 },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ code: 'PRESTIGE-GOLDEN-GROVE', price: 0 });
  });
});
