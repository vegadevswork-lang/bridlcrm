import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { sql } from 'kysely';
import { KYSELY, type DB } from '../db/db.js';
import { LEAD_SOURCES, LEAD_STATUSES, type LeadSource, type LeadStatus } from '../db/schema.js';
import { escapeLike, normalizeEmail, normalizePhone } from '../common/phone.js';
import type { AuthUser } from '../common/request.js';
import {
  buildSourceFields,
  buildSummary,
  resolveSource,
  SOURCE_LABELS,
  websitePhone,
  type WebsiteForm,
} from '../ingest/connectors/website.connector.js';
import type { CreateLeadBody, ListLeadsQuery, UpdateLeadBody } from './leads.schemas.js';

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  site_visit: 'Site Visit',
  closed: 'Closed',
};

interface EnquiryRecord {
  source: LeadSource;
  summary: string;
  receivedAt: string;
  submissionId?: string;
  fields: Record<string, unknown>;
}

type Cursor = [string, number];

function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

function decodeCursor(raw: string): Cursor {
  try {
    const c = JSON.parse(Buffer.from(raw, 'base64url').toString()) as unknown;
    if (Array.isArray(c) && c.length === 2 && typeof c[0] === 'string' && !Number.isNaN(Date.parse(c[0])) && Number.isSafeInteger(c[1])) {
      return c as Cursor;
    }
  } catch {
    /* fall through */
  }
  throw new BadRequestException('cursor: invalid');
}

function parseDetails(raw: unknown): Record<string, unknown> & { enquiries?: EnquiryRecord[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return { ...(raw as Record<string, unknown>) };
}

@Injectable()
export class LeadsService {
  constructor(@Inject(KYSELY) private readonly db: DB) {}

  async ingestWebsite(form: WebsiteForm) {
    const phone = normalizePhone(websitePhone(form));
    if (!phone) throw new BadRequestException('phone: not a valid phone number');

    const source = resolveSource(form);
    const email = normalizeEmail(form.email);

    return this.db.transaction().execute(async (trx) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`lead:${phone}`}, 0))`.execute(trx);

      let resolvedProject: { title: string; location: string } | null = null;
      if (source === 'project_enquiry' && form.projectId) {
        resolvedProject =
          (await trx
            .selectFrom('properties')
            .select(['title', 'location'])
            .where('code', '=', form.projectId.trim().toUpperCase())
            .executeTakeFirst()) ?? null;
      }

      const summary = buildSummary(source, form, resolvedProject);
      const fields = buildSourceFields(source, form, resolvedProject);
      const now = new Date();
      const entry: EnquiryRecord = {
        source,
        summary,
        receivedAt: now.toISOString(),
        ...(form.submissionId && { submissionId: form.submissionId }),
        fields,
      };

      const existing = await trx
        .selectFrom('leads')
        .selectAll()
        .where('phone', '=', phone)
        .forUpdate()
        .executeTakeFirst();

      if (!existing) {
        const details = { ...fields, enquiries: [entry] };
        const created = await trx
          .insertInto('leads')
          .values({
            name: form.name.trim().slice(0, 160),
            phone,
            email,
            source,
            summary,
            status: 'new',
            details: JSON.stringify(details),
            created_at: now,
            updated_at: now,
          })
          .returning('id')
          .executeTakeFirstOrThrow();

        await trx
          .insertInto('lead_history')
          .values({
            lead_id: created.id,
            kind: 'created',
            summary: `${SOURCE_LABELS[source]}: ${summary}`,
            data: JSON.stringify({ source, summary, fields }),
            created_at: now,
          })
          .execute();

        return { leadId: created.id, created: true, duplicateSubmission: false };
      }

      const prev = parseDetails(existing.details);
      const enquiries = Array.isArray(prev.enquiries) ? [...prev.enquiries] : [];
      if (form.submissionId && enquiries.some((e) => e.submissionId === form.submissionId)) {
        return { leadId: existing.id, created: false, duplicateSubmission: true };
      }

      enquiries.push(entry);
      const mergedDetails = { ...prev, ...fields, enquiries };
      const reopened = existing.status === 'closed';

      await trx
        .updateTable('leads')
        .set({
          name: existing.name || form.name.trim().slice(0, 160),
          email: email ?? existing.email,
          source,
          summary,
          status: reopened ? 'new' : existing.status,
          details: JSON.stringify(mergedDetails),
          updated_at: now,
        })
        .where('id', '=', existing.id)
        .execute();

      await trx
        .insertInto('lead_history')
        .values({
          lead_id: existing.id,
          kind: 'enquiry',
          summary: `Repeat ${SOURCE_LABELS[source]}: ${summary}`,
          data: JSON.stringify({ source, summary, fields, reopened }),
          created_at: now,
        })
        .execute();

      return { leadId: existing.id, created: false, duplicateSubmission: false };
    });
  }

  async list(f: ListLeadsQuery) {
    let q = this.db.selectFrom('leads').selectAll();

    if (f.source) q = q.where('source', '=', f.source);
    if (f.status) q = q.where('status', '=', f.status);

    if (f.q) {
      const digits = f.q.replace(/\D/g, '');
      const like = `%${escapeLike(f.q)}%`;
      if (digits.length >= 4 && digits.length >= f.q.replace(/[\s+()-]/g, '').length) {
        q = q.where('phone', 'like', `%${digits}%`);
      } else {
        q = q.where((eb) =>
          eb.or([
            eb('name', 'ilike', like),
            eb('summary', 'ilike', like),
            sql<boolean>`coalesce(email::text, '') ilike ${like}`,
            eb('phone', 'like', like),
          ]),
        );
      }
    }

    if (f.cursor) {
      const [ts, id] = decodeCursor(f.cursor);
      q = q.where(sql<boolean>`(created_at, id) < (${ts}::timestamptz, ${id})`);
    }

    const rows = await q.orderBy('created_at', 'desc').orderBy('id', 'desc').limit(f.limit + 1).execute();
    const hasMore = rows.length > f.limit;
    const items = hasMore ? rows.slice(0, f.limit) : rows;
    const last = items.at(-1);
    const nextCursor = hasMore && last ? encodeCursor([last.created_at.toISOString(), last.id]) : null;
    return { items, nextCursor };
  }

  async stats() {
    const [bySourceRows, byStatusRows] = await Promise.all([
      this.db.selectFrom('leads').select(['source', (eb) => eb.fn.countAll<number>().as('count')]).groupBy('source').execute(),
      this.db.selectFrom('leads').select(['status', (eb) => eb.fn.countAll<number>().as('count')]).groupBy('status').execute(),
    ]);

    const bySource = Object.fromEntries(LEAD_SOURCES.map((s) => [s, 0])) as Record<LeadSource, number>;
    for (const r of bySourceRows) bySource[r.source] = Number(r.count);

    const byStatus = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>;
    for (const r of byStatusRows) byStatus[r.status] = Number(r.count);

    const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
    return { total, bySource, byStatus };
  }

  async get(id: number) {
    const lead = await this.db.selectFrom('leads').selectAll().where('id', '=', id).executeTakeFirst();
    if (!lead) throw new NotFoundException('Lead not found.');

    const [notes, history] = await Promise.all([
      this.db.selectFrom('lead_notes').selectAll().where('lead_id', '=', id).orderBy('created_at', 'desc').orderBy('id', 'desc').limit(100).execute(),
      this.db.selectFrom('lead_history').selectAll().where('lead_id', '=', id).orderBy('created_at', 'desc').orderBy('id', 'desc').limit(100).execute(),
    ]);

    return { ...lead, notes, history };
  }

  async create(user: AuthUser, b: CreateLeadBody) {
    const phone = normalizePhone(b.phone);
    if (!phone) throw new BadRequestException('phone: not a valid phone number');
    const email = normalizeEmail(b.email);
    const summary = b.summary || `${SOURCE_LABELS[b.source]} (added by ${user.name})`;
    const now = new Date();

    const leadId = await this.db.transaction().execute(async (trx) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`lead:${phone}`}, 0))`.execute(trx);
      const existing = await trx.selectFrom('leads').selectAll().where('phone', '=', phone).forUpdate().executeTakeFirst();
      const fields = { ...(b.details ?? {}), source: b.source };
      const entry: EnquiryRecord = { source: b.source, summary, receivedAt: now.toISOString(), fields };

      if (!existing) {
        const row = await trx
          .insertInto('leads')
          .values({
            name: b.name,
            phone,
            email,
            source: b.source,
            summary,
            status: 'new',
            details: JSON.stringify({ ...fields, enquiries: [entry] }),
            created_at: now,
            updated_at: now,
          })
          .returning('id')
          .executeTakeFirstOrThrow();

        await trx
          .insertInto('lead_history')
          .values({
            lead_id: row.id,
            user_id: user.id,
            actor_name: user.name,
            kind: 'created',
            summary: `Added manually (${SOURCE_LABELS[b.source]}): ${summary}`,
            data: JSON.stringify({ source: b.source, summary }),
            created_at: now,
          })
          .execute();
        return row.id;
      }

      const prev = parseDetails(existing.details);
      const enquiries = Array.isArray(prev.enquiries) ? [...prev.enquiries, entry] : [entry];
      await trx
        .updateTable('leads')
        .set({
          email: email ?? existing.email,
          source: b.source,
          summary,
          details: JSON.stringify({ ...prev, ...fields, enquiries }),
          updated_at: now,
        })
        .where('id', '=', existing.id)
        .execute();

      await trx
        .insertInto('lead_history')
        .values({
          lead_id: existing.id,
          user_id: user.id,
          actor_name: user.name,
          kind: 'enquiry',
          summary: `Manual update (${SOURCE_LABELS[b.source]}): ${summary}`,
          data: JSON.stringify({ source: b.source, summary }),
          created_at: now,
        })
        .execute();
      return existing.id;
    });

    return this.get(leadId);
  }

  async update(user: AuthUser, id: number, b: UpdateLeadBody) {
    const before = await this.db.selectFrom('leads').selectAll().where('id', '=', id).executeTakeFirst();
    if (!before) throw new NotFoundException('Lead not found.');

    const email = b.email === undefined ? undefined : b.email === null ? null : normalizeEmail(b.email);
    const now = new Date();

    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('leads')
        .set({
          ...(b.name !== undefined && { name: b.name }),
          ...(email !== undefined && { email }),
          ...(b.status !== undefined && { status: b.status }),
          ...(b.summary !== undefined && { summary: b.summary }),
          updated_at: now,
        })
        .where('id', '=', id)
        .execute();

      if (b.status && b.status !== before.status) {
        await trx
          .insertInto('lead_history')
          .values({
            lead_id: id,
            user_id: user.id,
            actor_name: user.name,
            kind: 'status',
            summary: `Status changed from ${STATUS_LABELS[before.status]} to ${STATUS_LABELS[b.status]}`,
            data: JSON.stringify({ from: before.status, to: b.status }),
            created_at: now,
          })
          .execute();
      }
    });

    return this.get(id);
  }

  async addNote(user: AuthUser, id: number, body: string) {
    const exists = await this.db.selectFrom('leads').select('id').where('id', '=', id).executeTakeFirst();
    if (!exists) throw new NotFoundException('Lead not found.');
    const now = new Date();

    return this.db.transaction().execute(async (trx) => {
      const note = await trx
        .insertInto('lead_notes')
        .values({ lead_id: id, user_id: user.id, author_name: user.name, body, created_at: now })
        .returningAll()
        .executeTakeFirstOrThrow();

      await trx
        .insertInto('lead_history')
        .values({
          lead_id: id,
          user_id: user.id,
          actor_name: user.name,
          kind: 'note',
          summary: body,
          data: JSON.stringify({ noteId: note.id }),
          created_at: now,
        })
        .execute();

      await trx.updateTable('leads').set({ updated_at: now }).where('id', '=', id).execute();
      return note;
    });
  }

  async remove(id: number) {
    const res = await this.db.deleteFrom('leads').where('id', '=', id).executeTakeFirst();
    if (!res.numDeletedRows) throw new NotFoundException('Lead not found.');
  }
}
