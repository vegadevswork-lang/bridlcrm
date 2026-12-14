/**
 * Bridl360 website -> CRM connector.
 *
 * Copy this file into the website project (for example src/lib/bridl360-crm.js) and set
 * two environment variables in Vercel (Project -> Settings -> Environment Variables):
 *
 *   VITE_CRM_URL       https://<your CRM API address>        (no trailing slash)
 *   VITE_CRM_SITE_KEY  the WEBSITE_FORM_KEY value from the CRM API's .env
 *
 * The site key only identifies the website; it is not a password. The CRM limits each
 * visitor to 10 forms a minute and ignores bots that fill the hidden "company_website" field.
 *
 * Every function returns { ok: true } or { ok: false, error }.
 */

const CRM_URL = (import.meta.env?.VITE_CRM_URL || '').replace(/\/$/, '');
const SITE_KEY = import.meta.env?.VITE_CRM_SITE_KEY || '';

/** Budget buttons on the Contact page, by their id. */
export const BUDGET_IDS = ['under-1.3', '1.3-3', '3-6', '6-plus'];

function utmFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const utm = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid']) {
    const v = p.get(k);
    if (v) utm[k] = v.slice(0, 200);
  }
  if (Object.keys(utm).length) sessionStorage.setItem('b360_utm', JSON.stringify(utm));
  try {
    return JSON.parse(sessionStorage.getItem('b360_utm') || 'null') || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sends one lead to the CRM. Retries twice on a network error; the submissionId
 * makes sure a retry or a double click is stored once.
 */
export async function sendLeadToCRM(fields) {
  if (!CRM_URL || !SITE_KEY) return { ok: false, error: 'CRM is not configured (VITE_CRM_URL / VITE_CRM_SITE_KEY).' };
  const body = {
    submissionId: crypto.randomUUID(),
    page: window.location.pathname,
    utm: utmFromUrl(),
    ...fields,
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${CRM_URL}/v1/ingest/website`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Site-Key': SITE_KEY },
        body: JSON.stringify(body),
        keepalive: true,
      });
      if (res.ok) return { ok: true };
      if (res.status < 500 && res.status !== 429) {
        const j = await res.json().catch(() => ({}));
        return { ok: false, error: j.message || `CRM said ${res.status}` };
      }
    } catch (e) {
      if (attempt === 2) return { ok: false, error: String(e) };
    }
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
  return { ok: false, error: 'CRM did not answer' };
}

/** Contact page: "Request a 1-on-1 Consultation". */
export function sendConsultation({ name, email, countryCode, mobile, location, budgetId, bhk, propertyType, consent, company_website }) {
  return sendLeadToCRM({
    formType: 'consultation',
    name,
    email,
    countryCode,
    phone: mobile,
    location,
    budgetRange: budgetId || undefined,
    bhk,
    propertyType,
    consent: consent === true,
    ...(company_website && { company_website }),
  });
}

/** Project page: "Get Floor Plans & Direct Builder Price". */
export function sendProjectEnquiry({ name, email, phone, project, consent, company_website }) {
  return sendLeadToCRM({
    formType: 'project_enquiry',
    name,
    email,
    phone,
    projectId: project?.id,
    projectName: project?.name,
    location: project?.locality,
    consent: consent === true,
    ...(company_website && { company_website }),
  });
}

/** Chat assistant: "Request Callback". */
export function sendChatCallback({ name, phone, lastQuestion, consent, company_website }) {
  return sendLeadToCRM({
    formType: 'callback',
    name,
    phone,
    message: lastQuestion ? `Asked the chat assistant: ${lastQuestion}` : undefined,
    consent: consent === true,
    ...(company_website && { company_website }),
  });
}
