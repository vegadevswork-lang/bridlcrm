import { z } from 'zod';
import { LEAD_SOURCES, LEAD_STATUSES } from '../db/schema.js';

export const listLeadsSchema = z.object({
  source: z.enum(LEAD_SOURCES).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(200).optional(),
});
export type ListLeadsQuery = z.infer<typeof listLeadsSchema>;

export const createLeadSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().min(6).max(30),
  email: z.email().max(254).optional().or(z.literal('').transform(() => undefined)),
  source: z.enum(LEAD_SOURCES).default('project_enquiry'),
  summary: z.string().trim().min(1).max(300).optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type CreateLeadBody = z.infer<typeof createLeadSchema>;

export const updateLeadSchema = z.strictObject({
  name: z.string().trim().min(1).max(160).optional(),
  email: z.email().max(254).nullable().optional().or(z.literal('').transform(() => null)),
  status: z.enum(LEAD_STATUSES).optional(),
  summary: z.string().trim().min(1).max(300).optional(),
});
export type UpdateLeadBody = z.infer<typeof updateLeadSchema>;

export const noteSchema = z.strictObject({
  body: z.string().trim().min(1).max(2000),
});
