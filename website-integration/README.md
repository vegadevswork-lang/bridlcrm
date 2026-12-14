# Connecting the Bridl360 website to the CRM

The Bridl360 website has three forms that send leads to the CRM via `POST /v1/ingest/website`:

1. `project_enquiry` (`sendProjectEnquiry`) — Project pages ("Get Floor Plans & Direct Builder Price")
2. `consultation` (`sendConsultation`) — Contact page ("Request a 1-on-1 Consultation")
3. `callback` (`sendChatCallback`) — Chat assistant ("Request Callback")

## How it works

1. The website posts JSON to `POST /v1/ingest/website` with `X-Site-Key: <WEBSITE_FORM_KEY>`.
2. The CRM checks the `company_website` honeypot field (bots get a silent `202 { accepted: true }` with nothing stored).
3. Valid leads are normalized (including `countryCode` + `phone` to E.164), deduplicated by phone into the single `leads` table, and immediately visible in the CRM UI.
4. Repeat enquiries from the same phone number update/append to `details` and the lead's history timeline rather than creating duplicate rows.

## Setup on the website (Vercel)

1. Copy `bridl360-crm.js` into your website project (e.g. `src/lib/bridl360-crm.js`).
2. Add environment variables on Vercel:
   - `VITE_CRM_URL`: public URL of `bridl360-crm-api` (no trailing slash)
   - `VITE_CRM_SITE_KEY`: matches `WEBSITE_FORM_KEY` in `bridl360-crm-api/.env`
3. Add the website's origin(s) to `CORS_ORIGINS` on `bridl360-crm-api` (e.g. `https://bridl.vercel.app,https://bridl360.in`).
4. Ensure each form passes `consent: true` and an optional hidden `company_website` spam trap.

## Seeded Projects

Running `npm run seed` in `bridl360-crm-api` seeds the 4 live projects:
- `BRIGADE-BARCELONA` — Brigade Barcelona (Kokapet)
- `PRESTIGE-GOLDEN-GROVE` — Prestige Golden Grove (Tellapur)
- `GODREJ-EPOQUE-NEOPOLIS` — Godrej Epoque, Neopolis (Kokapet)
- `SILPAS-RV-VIBHUMAN` — Silpa's RV Vibhuman (Kondapur)

## Response

`POST /v1/ingest/website` returns `202 { "accepted": true }` (or `400` on invalid fields, `401` on invalid `X-Site-Key`, `429` above 10 submissions/min per IP).
