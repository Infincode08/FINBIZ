# Deployment guide

Three separate things (per the product plan): **mobile app** (shopkeepers), **admin portal** (owner only, Vercel), **API** (one Node service + Postgres).
The marketing website is deferred. The UPI payment page is served by the API itself at `/pay/:token`.

```
Phone app (Capacitor) ──┐
                        ├──► API (Node 22, Express) ──► Postgres 16 (RLS)  + S3-compatible storage + SMTP
Admin portal (Vercel) ──┘         ▲ in-process scheduler (3-hourly summary, expiry reminders, backups)
Payment page /pay/:token ─────────┘
```

## 1. Database
1. Create Postgres 16 (Supabase, Neon, RDS, or self-hosted). Use the **direct** connection, not a transaction pooler, because the API sets `app.shop_id` per transaction.
2. As the owner role, create the restricted role the API will use:
   `create role infincode_app login password '...' nosuperuser nobypassrls;`
3. Run migrations as the owner, then grants: `MIGRATION_DATABASE_URL=... DATABASE_URL=... npm run migrate` (the script also applies least-privilege grants).
4. Create your owner login: `npm run admin:create -- you@domain 'StrongPassword!' 'Your Name'`.

## 2. API
`backend/Dockerfile` builds a Node 22 image (CI builds it on every push).
Set every variable in `backend/.env.example`. In production the server refuses to start without `SECRET_KEY` (≥32 chars).
Set `SHOP_ORIGINS` and `ADMIN_ORIGINS` to the exact web addresses of the app and the admin panel, or browsers there are refused (`render.yaml` has the GitHub Pages ones).
Put it behind HTTPS (Caddy, Cloudflare, or the host's proxy) and set `TRUST_PROXY=1`. Health check: `GET /api/health`.
Run **one** instance unless you set `JOBS_ENABLED=false` on the others (jobs are deduped in `job_runs`, so two instances are safe but wasteful).
Check: open `https://api…/api/health`, then register a test shop in the app and confirm the verification email arrives.

## 3. Admin portal (Vercel)
- Import the `admin/` folder as a Vercel project (framework Vite). Set `VITE_API_URL=https://api.yourdomain`. **No other variables; never put DB or service keys here.**
- `admin/vercel.json` adds the SPA rewrite and security headers (CSP, HSTS, frame-deny).
- Set `ADMIN_ORIGINS=https://your-admin-domain` on the API.
- Use a **Vercel Pro** team for a commercial product (Hobby is for non-commercial use). Turn on MFA for your owner account in Settings on first login.

## 4. Mobile app
Config: `frontend/.env` with `VITE_API_URL=https://api.yourdomain`. App id `com.infincode.manager`, name INFINCODE.
- **Android** (CI builds the debug APK): either push to GitHub and run the workflow `.github/workflows/mobile-and-backend.yml` (builds a debug APK; the release AAB step is commented out until you add a keystore as secrets), or locally: `cd frontend && npm ci && npm run build && npx cap sync android && cd android && ./gradlew assembleDebug` (Node ≥ 24 for the Capacitor CLI, JDK 21).
- **iOS** (needs a Mac): `cd frontend && npm ci && npm run build && npx cap sync ios && npx cap open ios`, set your Team under Signing, enable the Push Notifications capability and upload an APNs key to Firebase. A signed IPA needs your Apple Developer account; none was produced here. Phones need Android 8 or iOS 16, or later. The barcode plugin has no Swift Package, so **scanning is not in the iPhone build yet**. App Store review also needs a `PrivacyInfo.xcprivacy` file.
- Push: add `google-services.json` (Android) / `GoogleService-Info.plist` (iOS), set `FCM_SERVICE_ACCOUNT_B64` on the API and `VITE_PUSH_ENABLED=1` in the app build.
- Printer: Bluetooth **LE** thermal printers only (classic SPP printers are not supported by the plugin). Needs a physical test with your model.

## 5. Backups
The app creates per-shop JSON backups (checksummed, restorable by the shop owner, also available to expired shops for export). Separately, enable your Postgres host's daily backups / PITR; per-shop backups are not a disaster-recovery plan.
Restore drill: restore the provider snapshot to a new instance, run `npm run migrate`, point `DATABASE_URL` at it.

## 6. Credentials I need from you (one list)
| Needed for | What |
|---|---|
| Email OTP / verification / reminders | SMTP provider account (e.g. Resend, SES) + a sending domain with SPF/DKIM |
| Database | Postgres host account (or a server) |
| File storage | S3-compatible bucket + keys (or a persistent disk) |
| Admin portal | Vercel Pro account + domain |
| Push | Firebase project (`google-services.json`, service account), Apple APNs key |
| WhatsApp (optional; manual share link works without it) | Meta WhatsApp Cloud API token, phone-number id, app secret |
| iOS build | Apple Developer account + a Mac |
| Android release | Upload keystore, Play Console |
| Printing | one physical BLE thermal printer to test with |
| UPI | your UPI ID and QR image (set in the admin portal → Settings) |

## 7. Cost estimate (INR per month)
Prices read from vendor pages on 2026-12-12. USD→INR **₹92.75** (XE mid-market, same day). Excludes GST, bank FX margin, domain names, Play Store/Apple fees (not checked).

| Item | Verified price | ≈ ₹/month |
|---|---|---|
| Supabase Pro (Postgres, daily backups) | $25 incl. $10 compute credit | 2,319 |
| Supabase Small compute (the credit only covers Micro; Small is $15) | +$5 net | 464 |
| Vercel Pro for the admin portal | $20 per seat | 1,855 |
| Transactional email, Resend Pro (50,000/mo; Free is 3,000/mo with a 100/day cap) | $20 | 1,855 |
| Object storage, Cloudflare R2 | $0.015/GB-month (10 GB free); rising to $0.0185 for new accounts from 1 Jan 2027 | ~0–60 for the first 50 GB |
| API server, Hetzner CPX22 Singapore (2 vCPU) | €26.49 (+€0.50 IPv4), ex-VAT | not converted: no EUR rate fetched |
| **Total (excluding the API server)** | | **≈ ₹6,500** |

So roughly ₹6,500 + one small VM (about €27) per month for ~100 shops, i.e. about ₹65–90 per shop per month before your own time.
If each shop pays ₹499/month, 100 shops bring in ₹49,900. There is no payment-gateway fee because payments are direct UPI. SMS/WhatsApp message fees are extra and depend on Meta's rate card (not checked).
Cheaper start: Resend Free + Supabase Free would work for a pilot but Supabase Free pauses inactive projects and has no daily backups, so it is not suitable for paying customers.
