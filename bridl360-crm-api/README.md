# Bridl360 CRM API

Minimal backend for the Bridl360 CRM. Receives website leads from `bridl`, deduplicates by phone into one unified `leads` table, and serves the CRM frontend.

**Stack:** Node.js 22+, TypeScript, NestJS 12, PostgreSQL 17, Redis 7.4 (rate limiting), Kysely, Zod, and Vitest.

## Run locally

Requires Node 22+ and Docker.

```bash
cd bridl360-crm-api
docker compose up -d          # Postgres + Redis on 127.0.0.1
cp .env.example .env          # set JWT_SECRET (>=32 chars) and WEBSITE_FORM_KEY (>=16 chars)
npm install
npm run migrate               # applies db/migrations/0001_init.sql
npm run create-admin          # creates your admin login
npm run seed                  # seeds the 4 Bridl360 projects
npm run dev                   # builds & starts API on http://127.0.0.1:4000
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Build TypeScript and start the API server (`http://127.0.0.1:4000`) |
| `npm start` | Start built server (`dist/src/main.js`) |
| `npm run build` | Compile TypeScript |
| `npm run typecheck` | Typecheck without emitting |
| `npm run migrate` | Apply migrations |
| `npm run seed` | Seed the 4 real Bridl360 projects |
| `npm run create-admin` | Create or update an admin account |
| `npm run db:reset -- --yes` | Dev only: reset database schema & flush Redis |
| `npm test` | Run unit & end-to-end tests against `bridl360_test` |

## API Endpoints

- `POST /v1/ingest/website` (public, `X-Site-Key`, honeypot `company_website`) — accepts `project_enquiry`, `consultation`, `callback` payloads, deduplicates by normalized `phone`, returns `202 { accepted: true }`
- `POST /v1/auth/login`, `/v1/auth/refresh`, `/v1/auth/logout`, `/v1/auth/password`, `GET /v1/auth/me`
- `GET /v1/leads`, `GET /v1/leads/stats`, `GET /v1/leads/:id`, `POST /v1/leads`, `PATCH /v1/leads/:id`, `DELETE /v1/leads/:id`, `POST /v1/leads/:id/notes`
- `GET /v1/properties`, `POST /v1/properties`, `PATCH /v1/properties/:id`, `DELETE /v1/properties/:id`
- `GET /v1/users`, `POST /v1/users`, `PATCH /v1/users/:id`
- `GET /health`
