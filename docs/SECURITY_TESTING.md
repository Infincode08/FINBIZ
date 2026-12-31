# Security testing: what is actually covered

Automated: `cd backend && npm test` — 22 files, 369 tests, all passing on 2026-12-31 against a real Postgres 16 with the restricted `infincode_app` role.

| Area | Tested | Where |
|---|---|---|
| Cross-tenant isolation (read/update by guessed id, lists, body-injected shop_id, other shop's item/customer/offer in a bill, other shop's files, raw-SQL RLS check, restore into another shop) | yes, two shops | `tenant.test.ts`, `saas.test.ts` |
| Row Level Security enforced for the API role | yes | `tenant.test.ts` |
| Password hashing (Argon2id), lockout after 5 failures / 15 min, DB-backed rate limits | yes | `auth.test.ts` |
| Email verification, forgot-password OTP: expiry, 5 attempts, resend cooldown, single use, no account enumeration, sessions revoked on reset | yes | `auth.test.ts` |
| Logout-all, session revocation, role permissions (owner/manager/cashier/staff) | yes | `auth.test.ts`, `business.test.ts` |
| Subscription expiry: exact-boundary maths, read-only mode (402), reads/export/renew still work | yes | `saas.test.ts` |
| Payment link: scoped token, expiry, single use, revocation, token misuse | yes | `saas.test.ts` |
| Payment approval only via owner API; duplicate UTR blocked; approve/reject effects | yes | `saas.test.ts` |
| Admin MFA (TOTP) and admin lockout; admin endpoints unreachable with a shop token | yes | `saas.test.ts` |
| Backup checksum failure, cross-shop restore refusal | yes | `saas.test.ts` |
| Cost, profit, salary, expense and purchase figures hidden from roles without the permission, in lists, totals and CSV | yes | `security.test.ts` |
| Billing maths (GST inclusive/exclusive, discount cap) and idempotent bill creation | yes | `bill.test.ts`, `business.test.ts` |

Not done (be aware): no third-party penetration test, `npm audit` runs in CI for all three packages (0 known holes on 2026-12-24),
no fuzzing, no test of TLS/headers on the real deployment (Vercel CSP/HSTS headers are configured in `admin/vercel.json` but not verified live),
no rate-limit test behind a real proxy (set `TRUST_PROXY` correctly or limits key on the proxy IP).

The phone app keeps its session token in the Android Keystore / iOS Keychain (`frontend/src/lib/token.ts`); not yet tried on a real phone.
In a browser there is no such store, so the web copy still uses `localStorage`.

Before real customers: turn `TEST_MODE` off and set `OWNER_CODES=1` (codes appear only in the owner panel) or `SMTP_URL` (codes are emailed). While it is on, `/api/test/code` hands anyone the email code of any address.
