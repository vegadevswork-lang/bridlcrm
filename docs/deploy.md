# Deploying Bridl360 CRM

- **Frontend (`bridl360-crm-demo`)**: Vercel (`bridl360-crm-demo/vercel.json`)
- **API, Postgres, Redis (`bridl360-crm-api`)**: Render (`render.yaml`)

## Render setup

1. Create a Blueprint in Render pointing to this repository (`render.yaml`).
2. `preDeployCommand` runs `node dist/src/db/migrate.js`, and `startCommand` runs `npm start`.
3. Open the Render Shell for `bridl360-crm-api` once to seed properties and create an admin:
   ```bash
   node dist/scripts/seed.js
   node dist/scripts/create-admin.js
   ```
4. Set `CORS_ORIGINS` to include your live website domains (e.g. `https://bridl.vercel.app,https://bridl360.in`).
5. Copy `WEBSITE_FORM_KEY` from Render into the website's `VITE_CRM_SITE_KEY` environment variable on Vercel.
