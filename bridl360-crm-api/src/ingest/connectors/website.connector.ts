import { z } from 'zod';
import type { LeadSource } from '../../db/schema.js';

export const WEBSITE_BUDGETS = {
  'under-1.3': 'Under ₹1.3 Cr',
  '1.3-3': '₹1.3 Cr – ₹3 Cr',
  '3-6': '₹3 Cr – ₹6 Cr',
  '6-plus': '₹6 Cr+',
} as const;

export const SOURCE_LABELS: Record<LeadSource, string> = {
  project_enquiry: 'Project Enquiry',
  consultation: 'Consultation',
  callback: 'Callback',
};

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

export const websiteFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(160),
  phone: z.string().trim().min(6, 'Phone is required.').max(30),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  email: z.email().max(254).optional().or(z.literal('').transform(() => undefined)),
  formType: z.enum(['project_enquiry', 'consultation', 'callback', 'site_visit', 'enquiry']).optional(),
  source: z.enum(['project_enquiry', 'consultation', 'callback']).optional(),
  projectId: optText(60),
  projectName: optText(160),
  location: optText(120),
  budgetRange: optText(60),
  bhk: optText(40),
  propertyType: optText(60),
  message: optText(2000),
  consent: z.literal(true, { error: 'Consent is required.' }),
  submissionId: z.uuid().optional(),
  page: optText(500),
  utm: z.record(z.string().max(40), z.string().max(200)).optional(),
  company_website: z.string().max(200).optional(),
});

export type WebsiteForm = z.infer<typeof websiteFormSchema>;

export function resolveSource(f: WebsiteForm): LeadSource {
  const raw = f.source ?? f.formType;
  if (raw === 'project_enquiry' || raw === 'site_visit') return 'project_enquiry';
  if (raw === 'consultation' || raw === 'enquiry') return 'consultation';
  if (raw === 'callback') return 'callback';
  if (f.projectId || f.projectName) return 'project_enquiry';
  if (f.message) return 'callback';
  return 'consultation';
}

export function websitePhone(f: Pick<WebsiteForm, 'phone' | 'countryCode'>): string {
  return f.countryCode && !f.phone.startsWith('+') ? `${f.countryCode} ${f.phone}` : f.phone;
}

export function formatBudgetRange(v: string | undefined): string | undefined {
  if (!v) return undefined;
  return WEBSITE_BUDGETS[v as keyof typeof WEBSITE_BUDGETS] ?? v;
}

export function buildSummary(source: LeadSource, f: WebsiteForm, resolvedProject?: { title: string; location: string } | null): string {
  if (source === 'project_enquiry') {
    const project = f.projectName || resolvedProject?.title || f.projectId;
    const loc = f.location || resolvedProject?.location;
    return [project, loc].filter(Boolean).join(' · ') || 'Project enquiry';
  }
  if (source === 'consultation') {
    const budget = formatBudgetRange(f.budgetRange);
    return [f.propertyType, f.bhk, budget, f.location].filter(Boolean).join(' · ') || '1-on-1 consultation';
  }
  const cleanMsg = f.message?.replace(/^Asked the chat assistant:\s*/i, '').trim();
  if (!cleanMsg) return 'Chatbot callback';
  const text = `Chatbot callback: ${cleanMsg}`;
  return text.length > 220 ? `${text.slice(0, 217)}...` : text;
}

export function buildSourceFields(
  source: LeadSource,
  f: WebsiteForm,
  resolvedProject?: { title: string; location: string } | null,
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    source,
    consent: true,
    ...(f.page && { page: f.page }),
    ...(f.utm && Object.keys(f.utm).length && { utm: f.utm }),
  };

  if (source === 'project_enquiry') {
    return {
      ...base,
      ...(f.projectId && { projectId: f.projectId }),
      ...((f.projectName || resolvedProject?.title) && { projectName: f.projectName || resolvedProject?.title }),
      ...((f.location || resolvedProject?.location) && { location: f.location || resolvedProject?.location }),
    };
  }

  if (source === 'consultation') {
    const budgetLabel = formatBudgetRange(f.budgetRange);
    return {
      ...base,
      ...(f.countryCode && { countryCode: f.countryCode }),
      ...(f.location && { location: f.location }),
      ...(f.budgetRange && { budgetRange: f.budgetRange }),
      ...(budgetLabel && { budgetLabel }),
      ...(f.bhk && { bhk: f.bhk }),
      ...(f.propertyType && { propertyType: f.propertyType }),
    };
  }

  return {
    ...base,
    ...(f.message && { message: f.message }),
  };
}
