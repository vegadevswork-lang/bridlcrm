# Deploying Bridl360 CRM (Free Tier)

- **Frontend (`bridl360-crm-demo`)**: Vercel (`bridl360-crm-demo/vercel.json`)
- **API & Postgres (`bridl360-crm-api`)**: Render (manual Free Postgres + Free Web Service)

## Render manual setup (Free tier)

1. **Create Free Postgres** (`New -> PostgreSQL`, Region: Singapore, Plan: Free). Copy its **Internal Database URL** and **External Database URL**.
2. **Create Free Web Service** (`New -> Web Service`, connect your GitHub repo):
   - **Root Directory:** `bridl360-crm-api`
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm run start:prod` (runs `migrate.js`, `seed.js`, and starts the server)
   - **Health Check Path:** `/health`
   - **Environment Variables:**
     - `NODE_ENV=production`
     - `DATABASE_URL` = Internal Database URL from step 1
     - `JWT_SECRET` = random 32+ character string
     - `WEBSITE_FORM_KEY` = random 16+ character string
     - `TRUST_PROXY=1`
     - `CORS_ORIGINS=https://bridl.vercel.app` (comma-separated, include any custom domain)
3. **Create your admin user once from your PC** (since Render Free Web Services have no Shell tab):
   ```powershell
   $env:DATABASE_URL="<paste-External-Database-URL>"
   npm run create-admin
   Remove-Item Env:DATABASE_URL
   ```
4. Set `VITE_CRM_URL` and `VITE_CRM_SITE_KEY` on your website's Vercel project and redeploy.
