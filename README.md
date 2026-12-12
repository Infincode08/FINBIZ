# INFINCODE Business Manager

Mobile-first SaaS for small shops, sold as a subscription. Three separate surfaces:

| Folder | What | Stack |
|---|---|---|
| `frontend/` | Shopkeeper phone app (Android/iOS via Capacitor) | React 19, Vite, Tailwind, Capacitor 9 |
| `admin/` | Owner admin portal (deploy to Vercel; holds no secrets) | React, Vite, Tailwind |
| `backend/` | API, jobs, payment page | Node 22, Express 5, Postgres 16 with Row Level Security |

Docs: [Deployment + costs](docs/DEPLOYMENT.md) · [ER diagram](docs/ER_DIAGRAM.md) · [Security testing](docs/SECURITY_TESTING.md) · [Load test](docs/LOAD_TEST.md)

## Run locally
```bash
# Postgres 16 running, a superuser URL for migrations, and the restricted role infincode_app (see docs/DEPLOYMENT.md §1)
cd backend && npm ci && cp .env.example .env   # edit; for local dev SECRET_KEY may be left unset
npm run migrate && npm run admin:create -- you@example.com 'Sup3rSecret!' && npm start      # :4000
cd ../frontend && npm ci && npm run dev    # :5173  (proxies /api to :4000)
cd ../admin && npm ci && npm run dev -- --port 5174
cd ../backend && npm test      # 71 tests (needs MIGRATION_DATABASE_URL, see test/helpers.ts)
```
In dev, emails are written to the `email_outbox` table instead of being sent.

## Status
See the final report in the project thread for what is implemented, tested and blocked. The marketing website is intentionally not built yet.
