# Bridl360 CRM — Frontend

Minimal web dashboard for managing Bridl360 website leads (`project_enquiry`, `consultation`, `callback`) and properties.

## Run locally

Start `bridl360-crm-api` first (`npm run dev` on port `4000`), then run:

```bash
cd bridl360-crm-demo
node dev-server.mjs
```

Open **http://localhost:5180** and sign in with the account created via `npm run create-admin`.

`dev-server.mjs` has no npm dependencies and proxies `/v1/*` and `/health` to `API_URL` (default `http://127.0.0.1:4000`), while serving `/config.js` with `WEBSITE_FORM_KEY` from `../bridl360-crm-api/.env`.
